# K3 audit: package electrical physics

Date: 2026-12-26 12:12 PST. Fresh-context audit of the 15 K3 records and of SCREENING.md. Each record was checked against the paper text and rendered page images. No simulations were run and no existing file was changed. Hand estimates by the auditor are labelled "audit estimate"; they are closed-form and one-dimensional.

## Verdicts

| Record | Grade in record | Verdict | Grade |
|---|---|---|---|
| ingerly2019-foveros-tsv-rc | B, now | Correct with changes | B |
| krupka2006-silicon-dielectric-resonator | B, now | Correct with changes; Q and energy fractions are not available from the axisymmetric solver | B |
| vijaykumar2022-vialess-glass-interconnect | B, gap | Correct with changes | B |
| yu2022-ferrite-solenoid-glass | B, gap | Correct with changes | B |
| yu2024-solenoid-balun-glass | B, gap | Correct with changes | B |
| chen2026-w-band-glass-patch | B, gap | Correct with changes | B |
| thomas2022-cryogenic-bond-link | B, now | Downgrade | C |
| watanabe2025-tsv-cavity-suppression | B, now | Downgrade | C |
| do2025-rdl-trace-self-heating | B, now | Downgrade | C |
| takano2024-glass-cpw-tgv-loss | B, chunk4 | Downgrade | C |
| avula2025-dual-core-spiral | C, now | Confirmed, small changes | C |
| nair2026-differential-cpwg-loss | C, chunk4 | Confirmed, small changes | C |
| nishida2023-prepreg-stripline-loss | C, chunk4 | Correct with changes | C |
| oh2025-stitch-chip-transition | C, gap | Correct with changes | C |
| zhang2025-parylene-tsv-capacitance | B, now | Reject as a validation case; keep as a documented miss | none |

After the audit: 6 grade B, 8 grade C, 1 rejected, no grade A. Only ingerly2019 and the frequency targets of krupka2006 are grade B and fully runnable with the engine as it is (yu2022 only for DC resistance).

All 15 target sets are measurements. Unless listed below, target values, units, conditions and locators are right.

**DOIs.** All 15 resolve on Crossref with matching titles and authors. Corrections: Do 2025 pages are 2269-2278; Nair 2026 pages are 48-54; Chen 2026 is now published as "A Stacked-Glass Wafer-Level Antenna for W-Band Scalable Phased Arrays", vol. 16, no. 10, pp. 2382-2389, while the record uses the accepted version.

**Restrictions.** No paper is marked confidential. The 12 IEEE PDFs carry a restricted-use mark, and the atlas source entries that were checked mark the files as local only. Do not commit PDFs or cropped figures.

**Files.** All 15 YAML files parse.

## Engine check

| Module | Found in code | Effect on records |
|---|---|---|
| `currents` | DC, 2D, axisymmetric and 3D; scalar conductivity per cell; no contact resistance; no iteration on temperature | ingerly, thomas: right. do2025: conductivity must be set at the measured trace temperature |
| `electrostatics` | 2D, axisymmetric, 3D; capacitance matrix | right |
| `magnetostatics` | axisymmetric only; permeability per cell; inductance matrix | avula: right. 3D magnetics is a gap, as yu2022 says |
| `emw` | 3D closed-cavity eigenmodes; metal walls or natural magnetic walls; dielectric Q by perturbation; no ports, radiation or driven solve | watanabe: solver exists. Vijaykumar, Yu 2024, Chen, Oh: gap, as stated |
| `emw-axisym` | Outputs frequency, azimuthal order, axial field fraction and field. No Q, no loss tangent, no per-domain energy fraction | krupka: only the frequency targets run now |
| Chunk 4 plan (DevLog-068) | 2D eddy currents with conductor loss, R' and L'. No dielectric line loss, no roughness, no 3D driven EM | takano, nishida, nair: conductor part only. "chunk4" must say so |

## Materials check

| Material | Held in `materials/` | Gap for these records |
|---|---|---|
| copper | resistivity 200-600 K, bulk annealed; the file says plated and thin-film copper is not covered | No 4 K value (thomas). Plated copper must be an assumption everywhere |
| silicon | permittivity 150-370 K, taken from Krupka 2006 | No 4 K value (watanabe). Not independent for krupka2006 |
| titanium, TiN film | no resistivity | thomas |
| silica films, fused silica, borosilicate glass | oxide 3.9; fused silica 3.75 at 100 MHz, loss N/A; borofloat33 4.6 / 0.0037 at 1 MHz only | No GHz data (yu2024) |
| polyimide | 2.9 / 0.002 at 1 kHz only | nair |
| abf-gl102 | permittivity N/A | vijaykumar |
| SnAg, parylene, alkali-free glass, prepreg, ferrite, build-up films GL-103 and GX-92 | not held | records that use them need a sourced value |

## ingerly2019

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | sanity_check, resistance | The values 50.4 / 28.3 / 18.1 / 12.6 mohm are about 10 % above bulk copper. With 1.72e-8 ohm m and a 0.51 um liner the result is 45.9 / 25.8 / 16.5 / 11.4, that is -21 / -8 / -13 / -5 % against 58 / 28 / 19 / 12 (audit estimate) | Recompute. As written, 7 um fails its 15 % and 11 um its 10 % |
| major | sanity_check, capacitance | 105.6 / 171 / 203 fF belongs to a 0.50 um liner. For 0.51 um, calibrated to 135 fF at 9 um, it is 103 / 167 / 199; 13 um is -8.2 % and just fails 8 %. The miss grows steadily with diameter: +3 % at 7, -4.5 % at 11, -8 % at 13 um (audit estimate) | State that a constant-liner model gives too weak a trend |
| major | missing | Barrier thickness is not given; Fig 8 shows a bright layer of roughly 0.11 um if the hole is 9 um, but the image has no scale. Via length is "approximately" 75 um and scales both R and C | Add both, and the possible change of liner thickness with depth. A 0.11 um barrier gives 49.5 / 27.3 / 17.2 / 11.9 mohm (audit estimate) |
| major | suggested_tolerance | See above | R 15 %, 20 to 25 % at 7 um; C 10 % at 7, 11 and 13 um; plus the trend C(13)/C(7). The null model "C proportional to diameter" gives 196 fF at 13 um, -10 %, so the capacitance test is weak |
| minor | missing, contacts | R is a four-point Kelvin value and C is a regression over comb arrays, so pads are largely removed already | Weaken the reason given |

## krupka2006

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | targets or given | Table I also gives the parasitic Q (38950 / 18030 / 16200). Without it the HE111 Q comes out near 1210, +6.7 %, and fails 5 %. With it the three Q values close at 550 / 1134 / 4038 (audit estimate) | Add parasitic Q as given |
| major | engine | See the engine check | Frequency targets: now. Energy fractions and Q: missing post-processing in `emw-axisym` |
| major | suggested_tolerance, HE111 frequency | 0.5 % contradicts the record's own note that the quartz support can shift it by more. Support height is only in a sketch (about 4.8 mm if drawn to scale). For 3 to 8 mm the shift is about 0.05 to 3 % (audit estimate) | 2 % until runs at 3 and 8 mm bound it |
| minor | geometry | Fig 1 shows a second, upper dielectric rod through the lid. The cavity is silver-plated copper | Add both |
| minor | targets | 6.62 GHz in Figs 2 and 3 is TE011 of the second cavity | Do not mix with the first |
| minor | materials | Silicon permittivity in the repo comes from this paper | TE011 is a consistency check only; HE111 and the energy fractions are the test |

## vijaykumar2022

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, feeds | Feed sizes belong to the patch size and band, not to the stack. 35 um gap and 200 um line: 160 and 300 um patches, 40-110 GHz. 15 um gap and 100 um line: 70 and 110 um patches, 110-170 GHz. Overall sizes are the same in Tables I and II | Reassign |
| major | targets, build-up-film band edges for 110 and 160 um | The authors blame the de-embedding for the reduced band, and the measured transmission touches 0 dB near 72 GHz (Fig 10) | Record, but do not use as pass or fail |
| major | suggested_tolerance | The 7 % band tolerance is tighter than the authors' own model at the lower edge of the 300 um patch (about 47 against 43.5 and 41.9 GHz, 9 to 13 %). The 0.4 dB loss tolerance is loose: authors' misfit is at most 0.14 dB and the whole trend about 1 dB | 12 % at that edge, 7 % elsewhere; loss 0.25 dB |
| major | missing | 4.72 is the permittivity of the film-glass-film laminate. The bare glass value needed for the other stack is not given | Add |
| minor | missing | Copper is 6 um in Sec II and 5 +/- 0.5 um in Sec III; line neck and ground cut-outs only in photos; the foam is on a metal chuck | Add |

## yu2022

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | suggested_tolerance, type 1 inductance | The authors' own model gives 235 against 209 nH measured, +12 %. The record allows 10 % | 15 % |
| minor | sanity_check, type 2 DC resistance | 783 against 663 mohm, +18 % | Name via diameter as the likely cause; keep DC resistance as report only until bounded |
| minor | missing | The type 2 core conflict (840 or 920 um) is already in the record and is confirmed. Text says ferrite gives 4 to 6 times, Fig 10 gives about 7 for type 1. Leads are visible in Figs 6 and 7, about 3 to 4 mohm each (audit estimate) | Add the ratio conflict and the leads |

## yu2024

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | missing | Laser via and pad diameters, build-up film permittivity, and glass permittivity at 3.5 GHz | Add |
| minor | geometry, turns | Seven bars per winding are visible (Figs 2c-d, 4c-d) and agree with 14 x 80 + 55 = 1175 um | Record as figure_read |
| minor | suggested_tolerance | Authors' model misses the centre by about 1.5 %; the record allows 8 % | 5 %, or keep 8 % and give the 4 to 7 um metal gap as the reason |
| minor | targets | Also stated: maximum in-band loss 1.15 dB, common-mode rejection 33.58 dB at 3.5 GHz and above 23 dB in band. Fig 5 reads 2.35-4.27 GHz | Add |

## chen2026

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, boundary_conditions | The measured part has a grounded metal frame with an opening round each patch, and spacings of 2.2, 2.13 and 2.34 mm (Fig 13). The authors attribute the difference from the isolated element to coupling and extra routing | Add. An isolated-element model is a simplification, not the measured object |
| minor | targets | Fig 17 also shows simulated array curves | Add as paper_sim |
| minor | missing; citation | Metal thickness and feed route length; final version now published | Add; recheck values against the final version |

## thomas2022

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | derivation of routing resistance | Link minus Kelvin gives 2.7e-8 ohm m, but its change from 300 to 4 K (2.0e-8) is larger than for pure copper (about 1.55e-8 to 1.7e-8). The difference therefore also holds the Al pads visible in Fig 5, and spreading | Add the Al pads; do not call the difference copper routing |
| major | missing, barrier resistance | The barrier resistance is set from the 4 K point. Its stated range, 1e-14 to 4e-14 ohm m2, moves the 300 K link by about 13 to 51 of 92 mohm (audit estimate), more than the 10 % claimed | Grade C |
| major | targets, 300 K | Table inputs alone give 43.0 + (52.7 - 13.4) = 82.3 mohm, -10.6 %, without any via model | The only real test is the 300 to 4 K difference: 49.1 measured against about 45.7 mohm |
| major | materials, in_repo | Copper is not held below 200 K; Ti and TiN have no resistivity | Mark as not held |
| minor | geometry | Fig 6 shows the 4 x 4 vias with a pitch of about 0.9 um, and voids at the bond interface | Layout is not N/A; add the voids |

## watanabe2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | targets, mode identity | The magnetic-wall model gives 6.27 / 8.86 / 14.0 GHz against 6.75 / 8.15 / 14.4 read: +8 / -8 / +3 %. Fringing can only lower the model, so the wall condition or the mode labels are wrong. The chip holder is not described | Grade C: the unknown wall condition moves the target more than the 4 to 5 % claimed |
| major | suggested_tolerance, 14.4 and 18.6 GHz | Model modes are only about 5 % apart there, and (2,2) at 12.5 and (3,2) at 16.0 GHz are left out of the list, so a 4 % window nearly always finds a mode | Drop, or require the full ordered list |
| major | targets, "none below 20 GHz" with vias | At 350 and 700 um pitch the cut-off is far above 20 GHz (about 37 GHz at 700 um, audit estimate). It cannot fail | Keep only the 1400 um case as a test (about 16 GHz) |
| minor | targets | 4.25 GHz is the smallest feature, about 1.5 dB. Broad dips near 5-7 and 19 GHz also occur with vias: line reflections, not cavity modes | Note |
| minor | geometry | Front via diameter is readable in Fig 5a, about 43 um; TiN is about 100 nm | Not N/A |

## do2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, stack | Fig 12c shows more copper layers below the tested trace and dielectric above it. The record has polymer on silicon without cover | Correct the section. The buried layers are not dimensioned |
| major | geometry, 4.7 and 3.9 um dielectric | May be the total layer thickness: the image shows about 1.3 um below the embedded trace, not 3.9 | The two readings give a ratio of 1.17 or 1.31, a mixed reading about 1.9 (audit estimate), against 1.23 +/- 4 % measured. Grade C |
| major | suggested_tolerance | 10 % passes both consistent readings, so the test does not tell them apart | Report only until the authors give the stack |
| minor | geometry | 1.5 um width with 4.6 um2 needs 3.1 um height, aspect 2.0; the image shows about 1.5 | Note the conflict |
| minor | materials | Seed is 50 nm Ti and 150 nm Cu (p. 2275) | Add |

## takano2024

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | missing | Glass permittivity and loss are neither in the paper nor in the repo. Line thickness is assumed; ground width and pads are unknown. Fig 14 forms a polymer layer before the lines, while Fig 19 shows them on the glass | Add the polymer conflict; metal directly on glass is an assumption |
| major | grade | The hand sum is 1.35 against 1.7 dB, -21 %. Nair 2026 has the same kind of unexplained gap and is graded C | Grade C |
| major | suggested_tolerance, via loss | 0.15 dB is larger than the spread between via types (0.11 to 0.14 dB); return-via layout is missing | Report only |
| minor | targets | At low frequency the curves start at 0.3 / 0.15 / 0.15 dB against 0.1 dB expected from DC resistance, and they look smoothed | Note a possible calibration offset |

## zhang2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| blocker | geometry, liner "about 3 um" | The paper's own section image (Fig 4, 20 um bar; silicon opening measures 54 um against 55 stated) shows about 4.1 um at mid-depth and 6.4 to 6.6 um near the ends | With 4.1 um the measured 0.50 pF needs a permittivity near 3.0, with 5 um about 3.7, not 2.16 (audit estimate). Liner thickness alone moves the target far beyond 15 % |
| major | missing | Parylene permittivity is not in the paper and scales the target directly. Pads about 100 um wide are not described as de-embedded | Two or more controlling inputs unknown |
| minor | targets | The stated leakage and leakage density give the reference area, 7.39e-4 cm2: a 49 um diameter over 480 um, the inner liner surface | Add if the miss is kept |

## avula2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| minor | sanity_check | 9 mm2 equals the area of the 3.4 mm winding disk | "core = footprint" is the lower bound, not the middle, of the range |
| minor | geometry | The cores have clearance openings for the vias (Figs 5b, 6b). Sample 3 layer thicknesses are in Fig 6c (60.9, 14.9, 26.4, 18.7, 26.9 um) | Add |

## nishida2023

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, line sections | Fig 17 shows real sections: A about 16.3 x 12.9, B shiny about 19.5 x 12.6, B matt about 21 x 10.8 um (figure_read), not the 26 um design width | Add. The shiny-to-matt difference is mixed with a section change and is not a pure roughness test |
| minor | missing | 26 um is the single-ended design and 22 um the differential one; which was measured is not stated. Fig 15 reads about 0.32 for A, the table 0.34 | Add |

## nair2026

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| minor | missing, label risk | Pixel scaling of Fig 3 confirms gaps and spacings 5/7.5, 10/18 and 16/21 um and the 16 um bridge height | Remove the label risk |
| minor | targets | Text and Fig 4a differ: 1.63 against about 1.75 dB, and 1.37 against about 1.46 dB at 65 GHz | Give both; use a 0.1 dB reading range |
| minor | geometry; targets | Dielectric above the lines is about 5 / 5 / 3 um (figure_read). The authors' model with pads fits the data | Add the cover, and the model curves as paper_sim; pads are the likely gap |

## oh2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry | The chip backside is fully metallised (p. 117). The board has a metal patch at its centre. Bump offset 50 um, edge extension 250 um, via caps 80 x 30 um, board 8 x 8 x 0.5 mm | Add all |
| major | targets, wire-bond reference | Forward and reverse transmission differ near 28 GHz, about -0.5 against -3 dB. A passive reciprocal part cannot do this | Use the comparison qualitatively only |
| major | suggested_tolerance | 0.7 dB is about half of the 1.3 dB target | Report only while grade C |
| minor | geometry | The comparison model uses 5 um copper traces | Trace thickness is partly given |

## Part 2: papers without a record

Worth a record: one, as grade C.

| Paper | Finding | Result |
|---|---|---|
| ectc51909.2023.00009 | Kelvin resistance 26.3 / 21 / 16.8 mohm at 11 / 12 / 13 um, confirmed in Fig 27; text gives 21 +/- 3 at 12 um. SCREENING.md omits that the oxide liner is given (300 + 100 nm). The via is "100 um thick" but the wafer is thinned to 110 +/- 1 um. Bulk copper inside the liner gives 21.0 / 17.5 / 14.7 mohm at 100 um and 23.2 / 19.2 / 16.2 at 110 um (audit estimate), so 4 to 20 % low. The measured ratio 11 to 13 um is 1.57, the model gives 1.43. Barrier thickness and tap layout missing | **Write a record, grade C**, resistance only, as a companion to ingerly2019 |
| ectc51687.2025.00060 | 45 +/- 2 and 58 +/- 1.5 mohm per link, Kelvin 20 and 22 mohm; metal thickness and link layout missing | Reserve, no record |
| ectc51846.2026.00218 | Via and pad sizes in Table 1; 0.29 / 0.88 / 0.87 / 1.1 ohm measured against 0.3 / 0.73 / 0.75 / 0.86 by the authors; line width, thickness and barrier missing | Reserve, no record |
| ectc51846.2026.00375 | 99 and 60 nH, 5.4 and 3.8 mohm; permeability extracted from the device itself, layer gap missing | No |
| ectc51687.2025.00076 | 1.17 and 1.24 nH loops; finger layout missing | No |
| vlsitechnologyandcir46783.2024.10631441 | Figures seen: rail about 27 ohm/um and via about 5.3 ohm for Mo. The authors' own Fig 10 shows strong dependence on slope and barrier; tap layout missing | Reserve, no record |
| 001c.147214 | 130 to 180 and 230 C at stated current densities, 1 or 2 um wide, 1600 um long; copper thickness and heat path missing | No |
| tcpmt.2025.3533388 | Sizes only in the supplement | No, until the supplement is held |
| ectc51909.2023.00316 | Keyword excerpts only. Superconducting line resistances measured; no complete geometry found | No |
| ectc.2013.6575597, tcpmt.2025.3628798, tcpmt.2026.3740312, ectc51529.2024.00125, ectc51687.2025.00141 | Keyword excerpts only: reliability, yield, superconducting transition, normalised values, process. No absolute electrical target with geometry found | No |

## Corrections to SCREENING.md

- Funnel and accepted table: grades change to 6 B, 8 C, 1 rejected.
- ectc51909.2023.00009: add the liner thickness and the 100 against 110 um length conflict.
- "chunk4" for the three line-loss records covers conductor loss only.
- krupka2006: split readiness into frequency (now) and Q or energy fractions (missing output).

## Not checked

- No model was run; every estimate here is closed-form.
- Supplements and cited references were not opened. The published version of Chen 2026 was not compared with the accepted version.
- Oh 2025 pages outside the cited figures and tables were only searched as text. Avula large-signal data was not checked. The ferrite permeability curve was read from a small plot.
- Part 2: only ectc51909.2023.00009 and vlsitechnologyandcir46783.2024.10631441 were seen as page images; the others from their text, six of them by keyword excerpts.
- ectc51906.2022.00053 and ectc51906.2022.00244 have garbled text and were not re-read. The remaining entries in the "Not read closely" list and in the rejected table were not re-read.
- Licence terms beyond the page stamps and the atlas source entries looked at.
