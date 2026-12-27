# Geometry recheck of finished papers

Written 2026-12-26T15:31:50-0800, section 5 added 2026-12-26T15:53:41-0800, section 6 added 2026-12-26T16:40:03-0800, section 7 added 2026-12-26T18:03:03-0800. Reason: the run of mueller2019 missed 21 of 23 values because our record misread the paper's geometry.

**Result: two faults in our records (mueller2019, wei2023) and one wrong assumption in a record (baghban2017). Seven differences between paper and model that matter: goppl2008, loi2018, xu2020, zhu2019, lin2022, malik2014 (trench length), schall2016 (definition of the times, not geometry). One paper contradicts its own number (sun2025). No geometry fault in the others, nor in the five papers of section 7.** The wei2023 correction makes the agreement worse; so does the made shape of baghban2017 for the band widths, while its centres get closer.

## Method
- Read the paper first: text, tables and every figure with a cross-section, as page images. Then compare with record and model: dimensions, layer coverage, boundary conditions, measured quantity, reference plane.
- **Every rerun below is not blind.** Reruns were made outside the repo with copies of the models. Frozen setups, results, limits and verdicts are unchanged.
- "Record" = our source file of the paper; "model" = our simulation input.
- A local copy was available for every paper. The supplement of xu2020 is not held.

## 1. mueller2019
| | Attempt 1, **blind** | Attempt 2, **not blind** |
|---|---|---|
| Geometry | silicone in the wells only | 0.5 mm silicone layer over wells and metal (Fig. 1 p.780, Fig. 2 p.781) |
| Within 5 % | **2 of 23** | 23 of 23 |
| Mean error, range | -7.4 %, -11.3 to -4.6 % | +0.2 %, -4.5 to +2.3 % |
| Straight line between the two calibration dips, no solver | | 23 of 23, mean +1.0 % |

- The paper tests little: the straight line passes everything as well.
- 10 of 12 Poisson ratios sit at the upper search limit 0.4999, so they are not measured by this fit.
- The step `vary` stopped on a unit error in the hook of attempt 2 (layer thickness only; graded values not affected). The sensitivities in `mueller2019/attempt-2/RESULT.md` come from a corrected scratch copy.

## 2. Papers with an open miss or a one-sided error
| Paper | Finding | Size (not blind) | What is wrong |
|---|---|---|---|
| wei2023, inner cells | **Fault.** The stated coefficient 5.7e4 W/(m2 K) is heat over the heater area, 8 x 8 mm x 75 % = 48 mm2 (eqs. 2.8 to 2.10, p.51). We applied it to the full 64 mm2, one third too much cooling. Chapter 7 does not repeat the definition. | With 4.28e4: outer cells 3.80 to 4.58 K (measured 3.6), inner 3.10 to 3.64 K (measured 2.68). **Worse**: +27 % and +36 %. | record and model |
| goppl2008 | **Difference.** Fig. 2 p.2, device E: beside the fingers the metal tapers to the line over about 100 um on the resonator side and stays wide on the feed side. The model has a 10 um bar and then a step. | Coupling capacitance +3.3 / 6.3 / 7.9 / 8.9 % for 2 / 4 / 6 / 8 pairs. Q 11058 / 1946 / 777 / 419 instead of 11752 / 2190 / 900 / 494 (measured 9800 / 1700 / 750 / 370). Errors fall from +20 to +33 % to +4 to +14 %. Coarsest mesh, applied as a ratio. Taper seen for 4 pairs only, assumed for the others. | model; record was silent |
| loi2018 | **Difference.** Fig. 4 and text p.5938: dielectric and contact metal cover coupon and ridge; the model has bare InP. Thicknesses are not in the paper. The cut of the attach layers 30 um beside the coupon has no effect. | With 0.2 um oxide and 0.28 um gold (**assumed**): 1 um oxide +15 to +1 %, SOI +21 to +9 %, thick BCB +11 to +3 %; but bare silicon +1.5 to -6 % and thin BCB +4 to -9 %. Every row falls by 5 to 16 % for 0.15 to 0.4 um gold. | model; the record called the effect small |
| xu2020 | **Difference.** Design gap 7 um (p.3), but the micrograph Fig. 1e shows an opening of 5.5 to 6.2 um against its own scale bar (pitch 26.75 against 26.5 um, so the scale holds). Which device and place is not stated. | 7.5 mm: 3.87 V becomes 2.76 to 3.28 V (measured 3.1). 13 mm: 2.23 V becomes 1.59 to 1.89 V (measured 1.9). | neither: we used the stated design |
| ingerly2019 | No clear fault. The paper does not say whether the diameter is of the hole or of the copper (Figs. 8, 9, 12). | If it is the copper, resistance falls by 21 to 28 % (hand calculation) and agreement gets worse; 13 um capacitance error would go from -8 to -12 %. | open in the paper |
| tian2020 | No geometry fault (Fig. 1b p.4). The spacing swing in Fig. 3c reads nearer 0.6 than 0.7 MHz; the simulated 0.53 would then lie within the limit of 0.15. | | neither; reading uncertain |
| jacques2019 | No geometry fault (Fig. 4 p.10463). Aluminium strips along the doped heater are left out; effect not computed. The authors' own model misses the measured time by the same amount (p.10467). | | neither |
| dulkeith2006 | No geometry fault (pp.3856-3857). | | neither |
| moldover1988 | No geometry fault (shell drawing, printed p.97). | | neither |
| heldenfels1952 | No geometry fault. The stresses come from strain gauges whose temperature correction scatters by roughly 12 % at the hot end (Fig. 3, p.25). | | neither |
| kukkadapu2026 | No geometry fault (Fig. 1 p.3, Table 1 p.5). No metal within 300 mm of the test (p.7). Turn counts are not printed; eddy currents in the magnet are left out. | | neither |
| krupka2006 | No geometry fault (Fig. 1 p.3996, Table I p.3997, ring p.3998). The paper gives 4.824 GHz in the table and 4.98 GHz in the text for the composite resonator. | | neither; paper contradicts itself |
| xie2013 | No geometry fault: all 24 walls match Fig. 1a p.2 at high zoom. | | neither |

## 3. Five papers that passed, drawn at random
Pool: the 13 finished papers with every graded value within its limit and not named above or still running: cai2019, curtis1938, didier2026, godbole2026, guo1990, huang2019, laer2015, phinney2009, simons1993, soltani2007, steel-bars, sun2016, yang2021. Draw: Python `random.Random(20261226).sample(pool, 5)`.

| Paper | Finding |
|---|---|
| laer2015 | **Difference, no verdict changes.** Fig. 1c p.2: the pillar is a curved cusp, 15 nm wide only at the top, and the walls lean by about 5 degrees. We used a straight 15 nm pillar and vertical walls. Rerun: 450 nm wire -0.3 %, 364 nm wire +1.3 % (error -2.9 to -1.6 %). |
| didier2026 | No geometry fault (p.2, Fig. 1). Widths of signal and ground are not in the paper and stay assumed. |
| steel-bars | No geometry fault in the 1960 tables (pp.148-149). For the 1961 square bars only the edge length and p.168 were re-read, not every length ratio. |
| curtis1938 | No geometry fault (p.404: diameter, wire, pitch, 1000 turns). |
| guo1990 | No geometry fault (disc 40.10 x 2.03 mm, rod 5.00 x 10.07 mm, full electrodes). Read as text, not as images. |

## 4. Three papers added later
| Paper | Finding | Size (not blind) | What is wrong |
|---|---|---|---|
| lin2022, three passes +35 %, ratio +42 % | Pass number, 4 um pitch, 10 um heater and layer stack match (Fig. 1c, 1e p.2). **The printed heated lengths are full turns (radii 24, 28, 32 um), but the drawn heater covers about 3/4 of a turn.** The quoted power is (Von2 - Voff2)/R at the pads (eq. 4, p.4), so it includes the leads. | None on our result: heater and passes shorten together. It does explain the authors' number. Their temperatures (Fig. 2a, 0.996 and 0.734 K/mW) are 4/3 of ours within 2 %, as for a 3/4-turn heater, but their phase uses full turns. Done consistently, their 9.0 mW becomes about 12 mW, like our 11.8. | record incomplete, now noted; **model not wrong.** The measured 8.73 mW stays unexplained; lead losses would widen the gap |
| seo2025, powers 12 to 24 % low, ratio 7 % high | Slab 4 um, gap 10 um, joined slab 20.8 um, heater 7 um, 1 um oxide from the rib top all match (Fig. 1 p.39949, pp.39950-39952). Heater length does not matter in 2D. The power is voltage times current at the source (p.39953), so pads and probes are included. The authors blame heat flow into the probes for part of their own 5 and 7 mW shortfall (p.39954). Gold pads lie close to the heaters (Fig. 6) and are not modelled. | Not computed. At the design etch our joined slab gives 69.3 mW against the authors' 69.6, but the narrow slab 44.5 against 48.6. This 8 % gap between two calculations is not explained. A heater of 200 instead of 11.9 W/(m K), a trial value, gives 46.8 mW and a ratio of 1.49. | neither for geometry; heat loss at the heater ends is missing from the 2D model |
| zhu2019, plain +21 %, block benefit too large | Stated dimensions match (p.2, trenches p.3), and our 18.3 and 15.0 mW agree with the authors' own 18.0 and 14.5. **The micrograph Fig. 3a differs from the design:** heater 0.87 instead of 1.0 um above the core, block 1.34 um wide at the base and 0.8 um at the top. It shows an amorphous-silicon device with block; the plain device is not shown. | With these heights and shape: plain +21 to +16 %, block +9.7 to +9.8 %, trenches +12.6 to +9.8 %, both +8.1 to +9.4 %. Power with block over without: 0.82 to 0.86 (measured 0.91), with trenches 0.86 to 0.90 (measured 0.90). | neither: model follows the stated design; made device differs |

## 5. Seven papers added after their runs
| Paper | Finding | Size (not blind) | What is wrong |
|---|---|---|---|
| schall2016, shift -40 %, rise +104 %, fall +70 % | **Difference: the times.** They are 10 to 90 % times under a 60 kHz square wave, seen through a detector with a 10 kHz lower cutoff (p.7875); the model gives a step response. Shift: the power is the total electrical power, so losses in the graphene leads (Fig. 1a, 3 to 4 um long) are in it. The optical ring lies about 0.45 um outside the middle of the heater. The paper names no conductivity for the thin silicon. A second measurement (3.33 mW, 0.89 to 0.90 nm) gives 0.27 instead of 0.33 nm/mW. | Same thermal model: step 6.11 us, periodic square wave 4.60 us, with the cutoff 2.97 us (measured 3.0 and 3.6; first-order filter **assumed**). Shift with the drawn offset 0.201 to 0.208 instead of 0.197 nm/mW; lead losses of 10 to 20 % lower it by as much. Against 0.27 the miss is -27 %. | record incomplete, model compares the wrong time; **shift: neither, open** |
| malik2014, ratio at 70 um -42 % | **Difference.** The ratio is per device, as we used it. Fig. 8b shows the trenches ending 12 to 20 um before the heater at both ends, so the metal there lies over solid silicon; the model has trenches as long as the heater. The picture shows a bent device, not the 70 um one. Contact pads and conductivity falling with temperature are also left out. | Ratio at 70 / 140 um: as run 1.40 / 1.14; overhang 12 um 1.91 / 1.29, 16 um 2.15 / 1.36, 20 um 2.41 / 1.43 (measured 2.42 / 1.42). With the wider trench and island of the picture and 16 um: 1.96 / 1.31. If the quoted length is that of the trench, 16 um gives 1.62 / 1.25. | record and model: assumption contradicted by the figure. Exact overhang of the measured devices not stated |
| sun2025, time constant -41 % | **The paper contradicts itself.** The text says 7 us, an exponential through its own curve (Fig. 2e) gives 5.3 to 5.6 us, its 40 kHz equals 4.0 us. Conformal oxide as in Fig. 1a. Small omissions: metal heat capacity, heater opening over about 8 % of the ring. | Against 5.6 us the error is -26 %, inside the 35 % limit. Flat oxide instead of conformal +21 %. Metal heat capacity about +5 % (estimate). | neither; the stated number is doubtful |
| baghban2017, 2 of 17 | **Wrong assumption: the named width is not the made top width.** Fig. 2c (sinusoidal, named 760 nm): about 245 nm at the top, 881 nm at the foot; corrugation at the foot about 67 instead of 125 nm. As run: 760 nm at the top, 1300 nm at the foot. The corrugation reading is right for both shapes (peak to valley of one wall, p.32328, Fig. 5). Period, length, cut and polarisation agree. Measured extinction saturates near 27 dB (scattering, polarisation, detection) for the rectangular shape only. | See the table below. **The made shape moves the centres from 60 to 70 nm too long to 35 to 50 nm too short and doubles the bands.** With the smaller corrugation the rectangular bands are 12 and 28 to 30 nm, the sinusoidal ones 10 to 23 nm. | record and model (width). **Sinusoidal bands, about 3 times too wide, stay open** |
| besse1994, best wavelength 1.56 instead of 1.52 um | Width 18, length 530 and 1060 um, access guides, index 3.3 agree. The equivalent width is defined by the beat length of two modes (eq. 1); we fixed it by the first mode. The authors' own mode analysis (Fig. 4) has its minimum near 1.535 um, their formula at 1.530. Bent access guides are left out by both. | Definition corrected: 1.554 to 1.551 um and 1.563 to 1.560 um. | neither; open |
| renaud2023, 4 of 7 | One 1 cm device per gap, wavelengths on a 3 um device. Figures and text differ by up to 4 % at 638 nm (0.47 against 0.45 V). Walls about 60 degrees and oxide as drawn agree. Contact and taper sections also modulate (Fig. 1d, 3 to 8 %) and are not in the model. | Walls of 55 to 75 degrees -0.8 to +2 %, oxide profile +0.5 %. Read from the figure, 638 nm is +8.8 %. The extra sections would lower our voltages towards the data. | neither; measured data uneven |
| nelan2022, voltage -33 %, impedance -8 % | Push-pull, 2 x 5.5 mm overlapped length, x-cut, field along z, 150 kHz: all as modelled. Gap 4 um and buffer 450 nm are design values; the buffer is etched back from 2 um and never measured. Whether the fluid was on for the voltage is not stated; fluid lowers it further. | Buffer counted from the nitride top: +4.7 %. An earlier device of the same group (Opt. Express 30, 9193, 2022): model 18 % low. The authors' own calculation is 3.3 V cm, ours 2.19. | neither; open. A thicker buffer or wider gap would move both misses the right way, but the paper has no such number |

baghban2017, centre wavelength and band width in nm (not blind, element size 2):
| Shape | Centre, rectangular / sinusoidal | Bands rectangular 50 / 125 | Bands sinusoidal 50 / 75 / 100 / 125 |
|---|---|---|---|
| Measured | 1530 / 1550 | 10.8 / 23 | 3.0 / 4.1 / 5.5 / 8.4 |
| As run | 1602 / 1612 | 11.4 / 27.2 | 8.3 / 11.8 / 15.4 / 19.1 |
| Foot 881 nm, 45 degree walls | 1495 / 1515 | 22.7 / 53.0 | 17.1 / 25.1 / 33.0 / 40.7 |
| Same, corrugation x 0.53 | 1494 / 1515 | 12.5 / 29.7 | 9.6 / 13.8 / 18.0 / 22.3 |
| Foot 881, top 245 nm, corrugation x 0.53 | 1480 / 1500 | 12.1 / 28.4 | 9.8 / 14.1 / 18.4 / 22.7 |

The factor 0.53 comes from one picture of one sinusoidal device; for the others it is assumed.

**Oxide index in `shared-optics/slab.ts`.** `nSiO2` is relative to air and 4e-4 low as an absolute index. Three finished runs use it so: baghban2017, xu2008a, koyaz2026, and only in the simple formula (baghban2017 also in a test for a guided mode, not for a result). The simulations take the index from the library. Effect: 0.007 % on a silicon group index, 0.0045 % on a lithium niobate guide index (0.1 nm). **No verdict can change**; the closest margin is 2.52 against 3 %.

## 6. Later findings, 2026-12-26 (not blind; blind results unchanged)
Added 2026-12-26T16:40:03-0800. The keys of all papers named here were open.

### Mesh refinement through the thickness of extruded layers
**Confirmed in the code.** `scaleSpecMesh` (`packages/physics/src/prepare.ts:168`) scales the element sizes, never the slice numbers `nz` or `dz`. Slices double only at levels 1/2, 1/4 and so on, where the level 1 mesh is split (`prepare.ts:234` onward). At levels such as 2, 1.4 or 0.7 a layer with `nz` keeps its slices (`packages/mesh/src/stack.ts:174`); a layer without `nz` or `dz` follows the element size.

| Paper | Levels | Slices per layer at each level | Refined through the thickness? | Extra solve with more slices | Verdict |
|---|---|---|---|---|---|
| loi2018, 3D end effect | 2, 1.4, 1 | 2 / 4 / 3 / 3 at all three | **No, at no level** | Twice the slices at level 1: 35.85 to 35.89 K/W, closed ends 38.553 to 38.549 | none graded; the stated -7 % end effect stands |
| phinney2009 | 2, 1, 0.5 | leg 12, 12, 24; shuttle 1, 1, 2 | Only 1 to 0.5 | See note beside its RESULT.md: position 197.8 to 199.4 um, heat ratio 6.64 to 6.61 | unchanged |
| wei2023 | 2, 1, 0.5 | 1, 1, 2 | Only 1 to 0.5 | See note beside its RESULT.md: at most 0.11 % | unchanged |
| ryu2012 | 2, 1, 0.5 | 2 and 1 at levels 2 and 1, doubled at 0.5 | Only 1 to 0.5 | Four times the slices at level 1: 69.01 to 69.07 MPa | unchanged |
| malik2014 | 2, 1.4, 1 | 12 / 8 / 5 at level 1, divided by the level in its hook | Yes | Twice the slices at level 1: ratio at 140 um 1.1427 to 1.1425 (pass needs 1.136), at 70 um 1.402 to 1.401 | unchanged, though the pass at 140 um stays marginal |
| liu2020 | 1, 0.7, 0.48 | silicon 1, 2, 3; films 1, 1, 2 (hook) | Yes | not needed | unchanged |
| wood1989 | 2, 1, 0.5 | core 1, 2, 4; skin 1, 1, 2 (hook) | Yes, skin only from 1 to 0.5 | Four times the slices at level 1: graded strains by at most 0.15 % (limit 0.6e-4, change 0.006e-4). Reported strains across the joint and shear in brass move by 5 to 42 %; the run already lists them as not converged | unchanged |

Built by their own scripts, not through these levels: godbole2026 (slices doubled separately, under 0.005 %), steel-bars (slices follow the element size), guo1990 (disc 2, 2, 3 slices over half the height; rod 6, 12, 20), goppl2008 (own grid, refined in height too). spinner1958 is a plain box and refines in all directions. All other finished runs are 2D or axisymmetric.

### arreolalucas2016, mode 12 -2.79 %, mode 25 +2.84 %
**Geometry, supports and numbering agree; the cause is the assumption of an isotropic metal in the fit.**
- Plate 1474 x 355 x 6.35 mm, no holes, free edges, density 2708 kg/m3: as in the paper (pp.10-13). It does not describe how the plate was held. Coils and magnets do not touch it.
- Numbering: in-plane modes only (p.11, Table 3 p.13). With the authors' constants (71.1 GPa, 0.36) an independent calculation (polynomials) gives all 95 of their computed values within 0.26 %, in the same order. No mode is missed or doubled. The same calculation repeats our blind frequencies to all printed digits.
- With one E and one nu, no choice fits all modes. The six low modes ask for a small shear modulus, which an isotropic metal only has at a high nu (0.41). That spoils modes 12 and 25.
- **Trial:** the same six modes, but the shear modulus free: E 71.6 GPa, nu 0.325, G 25.7 GPa, 5 % below the isotropic value. All nine graded modes then agree within 0.22 %, mode 95 within 0.63 %.

| Constants | Modes used for the fit | Mode 12 | Mode 25 | Root mean square over 95 modes |
|---|---|---|---|---|
| Blind run: 71.9 GPa, 0.41 | 1 to 6 | -2.79 % | +2.84 % | 1.0 % |
| Best isotropic pair: 71.05 GPa, 0.35 | 1 to 95 | -1.26 % | -0.19 % | 0.49 % |
| Shear modulus free | 1 to 6 | +0.08 % | -0.10 % | 0.27 % |
| Shear modulus free | 1 to 95 | 0.00 % | -0.01 % | 0.20 % |

A rolled plate can have such a direction dependence; the paper does not mention rolling or alloy. **Record: not wrong. Model: isotropy, which the blind file asked for, is what fails.** The authors' own fit misses mode 12 by 1.33 % for the same reason.

### liu2020, frequencies 4.3 to 4.4 % high (reported only)
**Layers, sizes and constants agree with Table 2 (p.8). The ideal clamp is the one clear simplification.**
- Fig. 4b, scaled on the length: beam 71 um wide, end plate 88 x 90 um, films end about 1003 um from the root (model 70, 90 x 90, 1010). Scaling on the beam width gives 1088 um in all, so the 1100 um include the plate. Films at 1003 um: +0.1 %.
- The beam is released by etching from the back (p.7). At the slot beside the root, the opening seen through it is about 5 to 9 um wider than the front trench on each side. The same overhang under the root is likely but cannot be seen.
- Trial with the 10 um silicon plate free over the opening beside the root:

| Overhang, um | 0 | 2 | 5 | 10 | 20 | 30 |
|---|---|---|---|---|---|---|
| First resonance against 11.463 kHz | +4.3 % | +3.6 % | +2.9 % | +1.8 % | +0.1 % | -1.2 % |
| Third over first, error | +0.1 % | +0.1 % | +0.1 % | +0.2 % | +0.2 % | +0.2 % |

- 5 to 9 um explain about 1.4 to 2.3 of the 4.3 %. The rest would need silicon about 0.3 um thinner than 10 um. The paper gives no measured thickness and no tolerance. The ratios do not tell the two causes apart. **Neither record nor model is wrong; open.** The graded ratios pass in every case.

## 7. Four papers on guided light and one on sound, each with a miss (not blind; blind results unchanged)
Added 2026-12-26T18:03:03-0800. The keys of all five were open. No fault in the five records' geometry; every size and layer agrees with text and figures. What differs or is missing:

| Paper | Finding | Size (not blind) | What is wrong |
|---|---|---|---|
| guha2013 | The authors' curves are not the printed formula with the printed inputs. Their uncoated ring is also above any calculation. | See below: 0.034 nm/K at 450 nm TE | Paper contradicts itself; no fault found in record or solver; cause of the measured excess open |
| boes2019 | The loss falls steeply with ridge width, which had not been varied. The onset also depends on the 20 nm of nitride left beside the ridge | Width 2.2 um, film 690 nm, nitride 1.996: onset 1488 nm (measured 1485), loss 11.5 dB/cm (measured 9) | Nothing in geometry or solver. Ridge width and remaining nitride were missing from the list of uncertain inputs |
| soldano1994 | Solver confirmed by a second code. The phase length depends steeply on the InP cap and the film | Cap 275 instead of 300 nm: 2.12 to 1.74 mm (measured 1.76) | Nothing; made thickness not in the paper. The planar estimate agrees by luck |
| kitoh1995 | Definitions agree. Measured TE loss lies below TM at small and at large offset | 0.015 to 0.035 dB per bend at 40 mm | Nothing; the limit (0.018 dB) is finer than the reading (0.02 dB) |
| romerogarcia2011 | The miss hangs on one point: the measured peak 2, by which all others are divided, is high. The authors' own calculation gives the same ratio as ours | Peak 5 over peak 1: +5 % instead of +19 % over peak 2 | Nothing in geometry or solver. Losses too small by far. Why peak 2 is high: open |

### guha2013, temperature drift too low at every width above 150 nm
**The gap is in the paper, not in our geometry.**
- **Fig. 1 against Fig. 3a, both the authors' calculation, 200 nm coating (figure_read):** at 350 nm TE Fig. 1a gives 0.050 nm/K, Fig. 3a 0.064. At 250 nm TM Fig. 1b gives 0.012, Fig. 3a 0.023. The curves of Fig. 3a fit Fig. 1 at a coating of about 120 to 150 nm, not the 200 nm of the caption.
- **Fig. 1 follows wavelength / mode index, not the printed wavelength / group index.** Our model, same inputs:

| Mode, width, coating | Fig. 1 (figure_read) | Our model, divided by mode index | Our model, divided by group index |
|---|---|---|---|
| TE, 450 nm, 30 nm | 0.107 | 0.119 | 0.065 |
| TE, 350 nm, 100 nm | 0.070 | 0.076 | 0.043 |
| TE, 350 nm, 150 nm | 0.054 | 0.060 | 0.037 |
| TE, 350 nm, 200 nm | 0.050 | 0.051 | 0.033 |
| TE, 250 nm, 100 nm | 0.039 | 0.036 | 0.019 |
| TM, 450 nm, 30 nm | 0.095 | 0.101 | 0.042 |
| TM, 350 nm, 100 nm | 0.056 | 0.065 | 0.028 |
| TM, 250 nm, 100 nm | 0.042 | 0.044 | 0.019 |

  The "about 0.1 nm/K without coating" of p.26559 has the same origin (inferred). A real ring follows the group index, so the agreement between their curves and their points does not support the inputs.
- **The measured excess is real and has nothing to do with the coating.** Their conventional silicon ring moves 0.091 nm/K (Fig. 3b, 1608.5 nm, 20 to 30 C). A 450 x 220 nm strip gives 0.075 in oxide and 0.077 in air, thermal expansion included. The size of that ring is not printed. The coated 450 nm guide is measured at 0.088, above what our model gives for the same guide with no coating at all (0.073 to 0.075).
- Inputs tried: silicon slope 1.82e-4 +-0.15e-4 (Li 1980) instead of 1.8e-4: up to 10 %. Thermal expansion of the chip: +0.002 to +0.003 nm/K. Wavelength 1540 or 1610 nm: up to 0.004. Coating 150 nm thick, or index 2.1: +0.001 to +0.006 at 450 nm.
- With the coating slope left free the best value is -0.4e-4 to -0.5e-4 1/K, and the points still miss by 0.015 to 0.017 nm/K (root mean square). Only a silicon response 1.6 to 1.7 times too large fits all nine points (0.008), which no property of silicon allows.
- Fig. 2a, scaled on its bar, shows a silicon block about 110 x 112 nm and a step of about 156 nm in the coating, where the text says 150 x 220. The block is a drawn overlay. A lower strip lowers the drift further. Dark seams run from the upper corners of the strip through the coating, so it is less dense there.
- **Open:** the cause of the measured excess (about 1.2 times without coating, more with it). Stress in the coating and the temperature reading of the stage are not described in the paper.

### boes2019, onset 48 nm too long, loss 5.6 times too high
**Geometry, crystal cut, light along Y, TE label and cladding agree (Sec. 2, Fig. 4 inset). Both misses close with small changes of inputs the paper does not give as measured values.** Reruns with the run's own method, element size 1.5:

| Change | Onset, nm | Extra loss, dB/cm |
|---|---|---|
| As run (2.0 um, film 700 nm, nitride 1.98, 20 nm left) | 1533 | 50 |
| Ridge 1.6 um | about 1559 | mode lost |
| Ridge 1.8 um | 1544 | 86 |
| Ridge 2.2 um | 1525 | 16 |
| Ridge 2.4 um | 1514 | 6.7 |
| 5 nm of nitride left beside the ridge | 1501 | 31 |
| Film 690 nm, nitride 1.996 | 1501 | 33 |
| Film 690 nm, nitride 1.996, ridge 2.2 um | 1488 | 11.5 |
| Walls 75 deg, 2.0 um at the foot | 1536 | 80 |
| Measured | 1485 | 9 |

- **Loss.** 0.2 um more width lowers it three times, 0.4 um seven times. The waves that leave through the two ridge walls cancel near some width; the paper cites this effect for silicon (refs. 12, 17) but gives no made width.
- **Onset.** The paper's 1510 nm uses nitride 1.996 (its ref. 18). An effective-index estimate gives 1526 nm with our 1.98, 1509 nm with 1.996, and 22 nm per 10 nm of film, as printed. The nitride left beside the ridge shifts it by about 2.2 nm per nm; it is what remains after etching 380 of 400 nm.
- The set of three changes was chosen after the key was open. It shows that the inputs can explain both values, not that they did.
- **Reading of the 9 dB/cm.** It is the step in Fig. 6a (about 4.5 dB over 5 mm). Below the step the TE signal is flat from 1477 to 1462 nm, 5.0 to 5.3 dB under the TM signal, with a ripple close to that of TM (figure_read). A rest of light in another path would look the same and would hide a stronger leak. Possible, not shown.
- **Open:** made width, film thickness, nitride index and remaining nitride. None is in the paper.

### soldano1994, TM phase length +21 %
**Record, layers and definition agree with Fig. 2 and Sec. IV. The two-dimensional result is right for the printed sizes.**
- Self-aligned etch: the stack ends at the ridge edge, side walls bare, no metal beside the ridge, as in the model.
- Own finite-difference code (one field component, graded grid): index difference 3.56e-4, length 2.12 mm, TM loss 0.67 dB/cm. Run: 3.54e-4, 2.13 mm, 0.67. Planar limit 4.17e-4 against 4.16e-4 exact.
- Fig. 4 read again: a fit of the TM extinction gives 1.77 mm; 2.12 mm would miss the points by 4 dB. The measured length is sound.
- The authors' 4.3e-4 comes from the effective-index method. We get 4.37e-4 with it at 1550 nm (the wavelength of their indices), 3.85e-4 at 1510 nm. The planar estimate (1.81 mm) lacks the ridge, which lowers the difference by 15 %. **Both agree with the measurement by luck.**

| Change (own code) | Length, mm |
|---|---|
| As printed | 2.12 |
| InP cap 285 / 275 / 270 nm instead of 300 | 1.88 / 1.74 / 1.67 |
| InGaAsP film 550 / 610 nm instead of 580 | 1.89 / 2.38 |
| Oxide 108 / 90 nm instead of 120 | 1.98 / 1.72 |
| Cap 285 and oxide 114 nm (5 % less each) | 1.82 |
| Ridge 1.6 / 2.4 um instead of 2.0 | 2.35 / 2.00 |
| 50 nm of InP left beside the ridge | 2.22 |
| InGaAsP index 3.38 / 3.40 instead of 3.39 | 2.05 / 2.19 |

- A cap about 8 % thinner, or cap and oxide each 5 % thinner, closes the gap. The paper gives no tolerance and no measured thickness, so this is a possible cause only.
- Fig. 1 shades the stack on the straight arm only. If it also covered part of the bends beside it (0.36 mm in all would be needed), the measured length would be too short by that much. Not stated, not excluded.

### kitoh1995, 30 mm TE +49 %
**Loss per S-bend, three junctions with twice the offset in the middle, 100 um shift, in-plane field = TE: all as in the paper.**
- Read again: 30 mm TE 0.056 dB, TM 0.087 dB (record 0.06 and 0.08). The model gives 0.089 for both.
- The same gap is in the series that was not graded: 40 mm without offset, TE 0.036 against TM 0.052 dB (Fig. 10a). Model 0.050.
- The authors name better guiding of TE through birefringence. A larger index step for TE (0.32 instead of 0.30 %) lowers the 30 mm loss to 0.072 dB, which would pass. But it raises the loss at 1.0 um offset from 0.523 to 0.583 dB, and the paper measures less there for TE (0.475) than for TM (0.51). **So that reason alone does not fit both ends.**
- TE lower at both ends looks like a constant part, 0.015 to 0.035 dB per bend, or 0.2 to 0.4 dB over the twelve bends in series. A different loss of the straight comparison guide could do that; not checked in the paper.
### romerogarcia2011, pressure peak 5 over peak 2 +19 %
**Array, radius, spacing, source distance, x = 0 at the first cylinders and the definition of the peaks agree with pp.4-5 and Fig. 5.**
- **Own multiple-scattering code repeats the run in every digit:** peaks 0.7375, 0.5451, 0.4057.
- **The authors' calculated curve (Fig. 5a2, red points) gives 0.40 for the same ratio (figure_read), our code 0.400 for their 10 or 11 columns.** So their theory misses this measured ratio as ours does.
- Read again, enlarged, over the same axis:

| Divided by | Peak | Measured (figure_read) | Simulated | Error |
|---|---|---|---|---|
| Peak 2 | 3, 4, 5 | 0.65, 0.50 to 0.52, 0.34 | 0.737, 0.545, 0.406 | +13, +5 to +9, +19 % |
| Peak 1 | 2 | 0.84 | 0.738 | -12 % |
| Peak 1 | 3, 4, 5 | 0.54, 0.42 to 0.44, 0.285 | 0.544, 0.402, 0.299 | 0, -4 to -8, +5 % |

- **The measured field holds something the model lacks.** Its dips stay at 0.27 to 0.42 of peak 2 (figure_read), the model has 0.04 to 0.13. The difference is as large as peak 5. The paper does not discuss it. Finite cylinder height, echoes or a wave of the other symmetry could do it.

| Tried in our code | Peak 5 over peak 2 |
|---|---|
| As run | 0.406 |
| Boundary layer at all walls (viscosity, heat) | 0.404 |
| Three times that | 0.401 |
| Air absorption 0.001 per m (assumed, above the usual few dB per km) | 0.406 |
| 3 mm rms error of all cylinder places, 12 draws | 0.398 +-0.011 |
| Radius 9.2 / 8.9 cm | 0.388 / 0.417 |
| Speed of sound 344 / 336 m/s | 0.414 / 0.401 |
| Source 5 cm off the axis, or microphone 4 cm off | 0.405, 0.403 |
| Source 5 cm and microphone 2 cm off together | 0.374 |
| Measured | 0.34 |

- **Losses do not matter.** Hand estimate for a wide tube (Kirchhoff) at 866 Hz: 0.005 per m, or 0.3 % over the 0.58 m between the peaks; the code gives 0.4 %. 16 % would be needed.
- Source and microphone both off the axis would bring the ratio inside the limit (+10 %). The paper states no alignment, and this does not fill the dips. **Cause open.**
- **Second stop band: the pass is weak, as the run agent says, but the band itself is right.** The curve is a plateau of 32 to 34 dB from 0.68 to 0.75, and "largest attenuation" picks any point of it: 0.719, 0.680 or 0.750 at 6.0, 6.5 or 7.0 spacings. The authors' own curve has its maximum near 0.75 (Fig. 6a, middle), the measurement near 0.722. The middle of the band above 15 dB does not depend on this choice: 0.716 simulated (0.722 with 9.08 cm), about 0.71 measured (0.67 to 0.75, figure_read).

## 8. Seven papers of round five (not blind; blind results unchanged)

2026-12-27 00:19. Reader did not run these papers. Order: paper with figures as images, notes, then record, model and result. Exceptions: hickmann2002 and burgess1923 blind files were already read in the earlier definition check.
All reruns below are **NOT blind**, one mesh level, in a working folder that is not kept here, so the numbers of the reruns cannot be repeated from this repository; frozen setups, limits and verdicts are unchanged. "Inference" marks what the paper does not state.

| Paper | Finding | Direction |
|---|---|---|
| burgess1923 | fault: slope and thickness of the thin plate; smaller one in the straight plate | thin worse, straight better |
| brooke2020 | fault: drawing shows a plate at both ends; ring width of the spacers not stated; air friction left out | first two worse, friction better |
| levy1949 | fault: steel ends at 2 in, not 2.5 in | three of four misses smaller, one larger |
| sun2022 | no geometry fault found | |
| stang1943 | no geometry fault found | |
| hickmann2002 | no geometry fault found; printed lengths are those of the field amplitude by Fig. 2 of the journal version (settled 2026-12-27, below) | factor of two explained, smaller difference open |
| hersh1979 (passed) | no geometry fault found; layout of one four-hole plate not stated | |

### burgess1923
- Agrees with Figs. 6 and 7: rim, hub, bore, apexes, gauge places (Fig. 10). Fig. 38 at 90 min agrees within the reading (couple 7: I read about 86, record 89 C).
- **Fault, thin wheel (Fig. 6, p. 383).** The plate does not run from apex to apex. Between the fillets the drawn faces have slopes of 0.40 (left) and 0.42 (right), about 22 degrees, measured on the page image. The model takes the line between the apexes: 0.285 on the face, about 16 degrees. The drawn plate is also thinner in the middle: about 0.53 in against 0.594 in; 11/16 in is printed at the neck at the hub, not at the apex.
- **Smaller fault, straight wheel (Fig. 7, p. 384).** The face without flange is drawn flat, the other slopes 0.044, and the plate lies about 0.1 in nearer the outer rim face. In the model the outer face slopes 0.034.
- Size, NOT blind, strain along the face as in attempt 2 (control gives back attempt 2):

| ksi at A, B, C, D, E | Measured | Attempt 2 | Drawn slope | Drawn slope and thickness |
|---|---|---|---|---|
| thin | -57.3, -26.1, 23.2, 58.4, 67.2 | -65.8, -29.3, 9.0, 39.7, 68.5 | -63.4, -35.2, 3.9, 32.1, 57.5 | -62.8, -36.0, 2.4, 29.7, 54.1 |
| thin, movement, in | 0.10 | 0.117 | 0.089 | 0.090 |
| straight | 36.2, 57.4, 65.0, 62.8, 50.8 | 23.3, 33.7, 47.0, 58.8, 70.2 | 37.1, 41.1, 46.6, 51.5, 57.3 | |
| straight, movement, in | 0.04 | 0.040 | 0.022 | |

  Against the same limits the thin wheel then also misses at C; the straight wheel no longer misses at E and still misses at B. The count stays 7 of 10.
- **Condition.** The temperature curve belongs to "a typical test on a rolled wheel" with its peak at 90 min; for the straight wheel the current was switched off at about 79 min (Figs. 34, 35, p. 400). So it is not this wheel's curve. Table 5 gives the maximum stress in time, not the stress at 90 min. Size not computed.
- Agreement with 9.75 in as middle of C: yes.

### brooke2020
- Agrees: plates 1 and 3 mm, gaps, hole radius 4 mm, R = 50 mm, lengths (Table 2, p. 8), rigid back. "Inner radius 100 mm" of the tube must be a diameter (inference, as in the model).
- **Fault, end of the stack.** Fig. 1 (p. 2) draws a plate at both ends. The main run ends with a gap at the back. Printed lengths do not decide: 35, 60 and 63 mm fit equal numbers, 31 mm fits a plate at both ends. The run's own variation (one more plate) gives +1.2 to +4.3 % for 1 mm plates, +22.6 and +13.0 % for 3 mm plates: **agreement gets worse**. With nominal gaps and one gap fewer: about +5 % (30 mm stack), +6.5 % (60 mm, 3 mm plates).
- **Not stated: ring width.** Gaps are made by "thin rings with outer radius equal to R" (p. 8), so the open gap is smaller than 50 mm in radius. A ring 5 mm wide (my example, not in the paper) raises the frequencies by about 10 %: **worse**.
- **Air friction and heat loss** lower the peak. Independent chain model (Bessel functions, NOT blind): -2 to -6 %; -2.7 % for the 30 mm stack and -5.3 % for the 60 mm stack with 3 mm plates. Applied to the frozen values: 229 Hz sample +5.1 % (limit 6), 185 Hz sample +6.7 % (limit 8); all eight inside. This holds only with the stack as modelled; with a plate at both ends the two misses stay (about +10 and +14 %).
- The chain model takes no widening of the flow at wide gaps and is 6 to 17 % below the finite-element values for 3 and 6 mm gaps; only its ratio with and without loss is used.

### levy1949
- Agrees: width 16 in, 46 in long, 19 in to the free end, sheet 0.026 in, ring 0.066 in to 5 in, angles by the authors' effective width, load direction towards the free end (Fig. 6b), gauges at 3.8, 6.0 and 12 in, means of front and back (Fig. 5).
- **Joint (Fig. 3, p. 402).** The pin turns in a steel bushing. Steel flanges reach r = 2 in, bolted through the sheet with spruce as core. From 2 to 2.5 in there is only aluminium, with a second 0.020 in sheet per side (about 0.106 in in total by the drawing). Ring sheets are bonded.
- **Fault.** The model is rigid to 2.5 in. This is the authors' assumption ("considered heavy enough", p. 401), but their own gauges at 2.25 in read up to 8.6e-4.
- Size, NOT blind, rigid to 2 in and 0.066 in outside it (upper bound, the second sheet is left out), strain in 1e-4:

| Place | Measured | Published run | Rigid to 2 in | Authors' formula, eq. 34, my evaluation |
|---|---|---|---|---|
| 3.8 in above | -7.67 | -4.73 | -5.82 | -5.45 |
| 6 in above | -8.81 | -6.95 | -7.57 | -6.17 |
| 3.8 in beside | 2.94 | 2.16 | 2.50 | 2.24 |
| 3.8 in below | 10.46 | 11.91 | 12.70 (worse) | 12.65 |
| 6 in below | 21.43 | 22.79 | 23.00 (worse) | 21.80 |

  The four misses remain misses. The authors' closed formula with a rigid centre misses the same four places in the same direction, so the miss belongs to the assumption of a rigid, evenly joined centre and not to the solver. A fitting that pushes harder than it pulls (contact, bolt play) fits the pattern: inference, not tested.

### sun2022
- Layers (p. 2, Fig. 1b, Table 1): aluminium fingers 200 nm, nitride 1 um over the whole width, molybdenum 200 nm under the finger area only, 72 um. The margin d runs from the edge of the molybdenum to the edge of the nitride: 96 = 72 + 2 x 12. The outer finger ends 1.75 um inside that edge. The model has all of this.
- Left out, small: nitride seed layer under the molybdenum (Fig. 5c, thickness not stated), about +0.6 % per 50 nm by the plate formula; molybdenum edge of 33.58 degrees, about 0.3 um per side; finite finger length 192 um, about +0.2 %. Together far from the 4 to 5.5 %. The first and the last improve agreement slightly.
- The paper also prints its own simulated frequencies. They come from COMSOL and were not used.

### stang1943
- Agrees with Fig. 1 (p. 17): 20 x 3/8 in, hole 9 x 18 in, three holes, middle one measured, 34.5 in from outer hole centre to the end at 54 in spacing, 4 in leg on the plate reaching 1 in beyond its edge, bolt line 1.5 in from the edge. Table 5 (p. 20): -2.39 on gross and -2.13 on net area, factor 1.12.
- The 54 in point: Fig. 4 (p. 23) has its peak on the round part, about 0.6 in from the start of the half circle (B). Model 0.71 in. Same place.
- Measured plate areas (Table 2) are 1.4 % above nominal; effect on the ratio small (not computed). Bonded legs against bolts: the run's variation gives 1.8 % towards the measurement, not enough for 7.6 %. Bolt play and the spread of three columns stay possible (inference).

### hickmann2002
- Agrees: pipes 1/2 and 3/8 in, hexagonal, "air-filling fraction of approximately 0.60" (p. 3): touching pipes of these sizes give 0.603, so wall and spacing are right. Polarisation is right: the paper's "TM" is the field across the rods. The gap of 0.1 mm between pipes is a model choice; closing it makes the miss about 6 to 8 % larger.
- Not stated: the row counts in the fit and the direction of the stack. The figures are missing in the cached copy. Only the 20-layer slab of the angle test is given.
- **Hint in the paper (inference).** For 20 layers it uses "the -15 dB points" for both polarisations (p. 4). A power length of 8.1 layers gives a band mean of -10.7 dB for a line through full power, a field length of 8.1 gives -21 dB. A band can be deeper than its mean, so this does not prove a factor of two. The words still say "1/e power decay length".
- To settle it: Fig. 2 with its insets in the journal version.
- **Settled, 2026-12-27 11:18 PST, not blind.** Journal version (J. Appl. Phys. 92, 6918, 2002) read by two readers, the second before seeing the numbers of the first. The insets of Fig. 2 (p. 6919) equal 10^(dB/20) of the curves of the same figure, averaged over the bands of the text, at 4, 8, 12, 16 and 20 layers in both polarisations: ln(inset)/ln(mean power) is 0.49 to 0.54 (0.5 is amplitude, 1 is power). At 8 layers: inset 0.28 and 0.52 (+-0.01), curves -10.7 and -5.6 dB (+-0.5 dB). An unweighted exponential fit to the insets gives 5.1 and 8.0 layers, printed 5.2 and 8.1. So the printed lengths are those of the amplitude, against the wording "power"; as power lengths they are 2.6 and 4.05, the frozen run has 2.93 (+13 %) and 3.99 (-2 %).
- **A smaller difference remains, cause open.** At 12 rows the simulated mean power is 0.032 and 0.111, the curves give 0.012 and 0.066. From 6 to 15 rows the simulated amplitude length is 25 to 48 % (across) and 9 to 21 % (along) longer than the one from the insets, depending on fit weighting and on whether the mean is of the amplitude or the root of the mean power.
- **Wave direction still an assumption.** The sketch in Fig. 1 (p. 6918) shows the wave along the rows of touching pipes; the model has it at right angles to them. In the frozen side run with the other direction there is no clear fall in the bands (lengths of thousands of rows). The fit of the paper uses 2 to 20 layers, the model 6 to 15.

### hersh1979 (passed)
- Agrees with p. 33 and Table IV (p. 109): cavity 50.8 x 38.1 mm, plate 1.02 mm, hole sizes 7.11, 3.56, 1.78, 0.89 mm, row of four through the centre (Fig. 29), resonance as zero reactance at 70 dB, temperatures of Appendix D. For 36 holes Table IV gives 1.19 mm, Appendix D 1.18 mm.
- Not stated: layout for 16 holes and more (said in the case) and for four holes at 2.5 diameters. Figs. 29a to d show rows only for 2 and 3 diameters. The run takes a row (+5.4 %); its own 2 x 2 square gives +3.3 %. Both pass.
- Walls without friction: errors are nearly all positive, as expected for a model without loss (inference).

## 9. Five setups of round six (not blind; blind results unchanged)

2026-12-27. Reader did not run these papers. Order: paper with figures as images, then record, model and result. No rerun was made; estimates by hand are marked. "Inference" marks what the paper does not state.

| Paper | Within the limit | Finding |
|---|---|---|
| peron2020 | 4 of 6 | no geometry fault found; the authors' own calculation misses the same two states |
| yoo2022 | 3 of 5 | no geometry fault found; contact on the whole top instead of a post in the middle, and post resistance left out: both make the simulated resistance too low |
| tolpygo2021, lines | 5 of 6 | no geometry fault found; the authors' own calculation is as much too high at the same height |
| tolpygo2021, slots | 3 of 3 | not a miss; same drawing rules as the lines |
| hickman1922 | 6 of 9 | no geometry fault found |

### peron2020 (90 % humidity and water)
- Agrees with p. 5, Fig. 3 and pp. 11 and 12: strip 70 x 10 mm, one ply along and five across, moduli, water contents, free strains.
- The authors' calculation from the same data gives about 0.0617 and 0.0834 1/mm (Fig. 3b, our reading), against 0.0476 and 0.0701 measured and 0.0632 and 0.0853 here. They state deviations of 0.013 to 0.014 1/mm.
- "Not saturated" is unlikely in water: the measured curve is flat after about 200 min.
- The measured strip is bent by 0.0035 1/mm at 50 % humidity; the model takes it as straight there. Too small to explain the misses.
- p. 12 also gives 0.0795 for another strip of an earlier paper: not used.

### yoo2022 (capacitance at 0 V, series resistance)
- Regions as in Fig. 6(b), p. 41987. The figure says "not to scale" and gives no width for the thin part of the contact regions (1 um assumed; 0.5 to 9 um changes the resistance by -2 to +29 % in the frozen side runs, so it cannot close a gap of 45 % by itself).
- The metal post stands on the middle of the thick part; the model has its contact on the whole top. By hand the way to the middle adds about 0.09 ohm cm: 38 % too low instead of 45 %.
- p. 41989: resistance and capacitance were fitted by iteration to the microwave response of the whole modulator, with a line without junction that the authors simulated. The resistance includes posts and contacts; no value is given for them.
- The capacitance hangs on the doping profile, which the paper does not give, and on the oxide drawn: 22 % too high at 1 V with the larger piece, where the frozen result is 16 % and passes.

### tolpygo2021 (microstrip at 2215 nm)
- pp. 6 and 7, Fig. 7: the paper names no other metal near the "isolated" microstrips and gives no width of the plane.
- The authors' calculation is also about 7 % too high at this height. They suspect thinner oxide; matching would take about 1.65 um, against 2.215 um nominal and 2.33 um in their section.
- The figure also has heights of 1415 and 1815 nm, left out of the grading before the run. The deviation grows from 1415 nm upwards: a trend, not one odd value.

### hickman1922 (15.77 cm at 3 kHz, 22.62 cm at 2 and 3 kHz)
- Agrees with p. 94: wire 5.19 mm (No. 4), pitch 6 mm, 160 turns, mean diameters 30.39, 22.62, 15.77 and 8.24 cm. The spacing in the worked example on p. 93 would make the wires overlap: misprint. The 15.77 cm coil was built in two sections, 110 and 50 turns, without a step in the pitch.
- Definition: Table 2, column Average, is the mean over all turns, measured one after another (pp. 95 to 97), with negative values for the end turns. Their sum is the resistance of the whole coil, as in the model.
- Conductivity: only the 1.72e-6 ohm cm of the worked example (p. 93). No temperature. How the direct-current resistance was obtained is not stated.
- p. 96: accuracy 1 or 2 % for the small coil, 4 or 5 % for the larger ones; wire diameter off by 1 % or more.
- The author's formula falls with the diameter (3.08, 2.93, 2.81, 2.68 at 3 kHz, middle turn), close to his measurement. It uses two flat layers whose distance is the **radius** of the coil (p. 96), so the agreement is no proof against the model.
- Lower conductivity and a thinner wire might bring the misses inside the limit: untested, computed for the smallest coil only, and it would not explain the fall with diameter. Cause open.

## Records changed (dated line in each)
- `K4/mueller2019-pdms-cavity-shrinkage.yaml`: layer, reference surface, pitch, straight-line remark.
- `M5/wei2023-hot-spot-maps-array-cooler.yaml`: coefficient 4.28e4 over the whole back face, 5.7e4 kept as printed.
- `P5/xu2020-thick-film-iq-arm.yaml`, `M2/goppl2008-finger-capacitor-q.yaml`, `K4/loi2018-transfer-printed-laser-thermal.yaml`, `P3/laer2015-si-nanowire-brillouin.yaml`, `K4/lin2022-spiral-and-straight-switch.yaml`, `P4/zhu2019-aln-block-heater.yaml`: figure readings added, design values kept.
- Section 6: no record changed.
- Section 7: no record changed.
- Section 8: no record changed.
- Section 9: no record changed.
- Section 5, dated note at the end, targets unchanged: `K4/schall2016-graphene-heater-ring.yaml`, `K4/malik2014-germanium-midir-undercut-heater.yaml`, `K4/sun2025-sic-ring-heater.yaml`, `P2/baghban2017-tfln-sidewall-bragg.yaml`, `P5/renaud2023-visible-mzm-gap-sweep.yaml`, `P5/nelan2022-sin-loaded-index-fluid.yaml`.

## Open, for a decision
1. Blind copies are not changed. Those of mueller2019 and wei2023 still carry the fault; correct them before anyone runs these papers again.
2. A second attempt, marked not blind, is worth it for goppl2008 (finger taper) and wei2023 (coefficient). For loi2018 and xu2020 the missing number is not in the paper, so a rerun would be a fit.
3. Rule for new records: compare every region of the paper's own model figure with the record, and note micrograph dimensions beside design values.
4. Done for schall2016 (`schall2016/attempt-3`, not blind): with the square wave and an assumed first-order filter 2.96 us, both times within the limit; without the filter 4.58 us, the rise misses. For malik2014 and baghban2017 the made dimensions come from one picture of another device, so a rerun would be close to a fit.
5. For sun2025 the 7 us should be shown with the 5.3 to 5.6 us of the paper's own curve beside it.
6. arreolalucas2016: a graded second attempt with a free shear modulus needs direction-dependent stiffness in plane stress, which the engine does not solve on its own (row 19 of ENGINE-FEEDBACK.md). Until then the finding rests on the separate calculation.
7. liu2020: the silicon thickness and the size of the back opening are not in the paper. The process handbook it cites (reference 26) may state tolerances; it is not held here.
8. guha2013: show the misses with the remark that the paper's own curves do not follow its printed formula. No further attempt: no stated input closes the gap.
9. boes2019: add ridge width and remaining nitride to the uncertain inputs of the record; the factor of 2 on the loss is too tight for an unknown width. Proposal; the record is unchanged.
10. soldano1994: the 10 % limit on the length does not include the cap and film thickness. The blind miss stands.
11. romerogarcia2011: for a later attempt, grade the middle of the second band above a fixed level instead of its maximum, and compare pressure peaks with peak 1 as well. The blind miss and the blind pass stand.
