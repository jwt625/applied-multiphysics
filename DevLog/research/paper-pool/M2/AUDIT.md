# Audit of the M2 records

Date: 2026-12-26. Second reading of the seven B records (none is A) and the nine Stavitski rows against page images; short check of the six C records. No record changed. "Estimate" = auditor calculation. The two Goppl estimates use a separate field solver written for this audit, not the engine; the Kukkadapu check ran on the engine.

No blocker, 6 major, 7 minor. Other stored values of the B records agree with the paper.

## Errors

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| goppl finger-capacitor | geometry, missing: ground distance | read from Fig. 2, +/-3 um | close-ups exist only for 4 pairs (about 33 um) and 1 pair (6.6 um). Targets with 8, 6 and 2 pairs have none. Both close-ups fit 0.66 times the width of the finger block, the ratio of the line; this gives 67, 50 and 15 um (inferred) | Fig. 2, p.2 | major |
| kukkadapu lvdt | response, "report only" because turns are not printed | proportional to turns | the drive is a voltage and the coil is inductive (about 390 ohm against 24.5), so only the turns ratio counts: 0.656 from the printed heights and layers if both coils share a wire pitch. Engine: 0.0129 against 0.01204 V/(mm V), +7 %. Usable at about 10 % | Table 1, p.5; p.12 | major |
| karimelahi | readiness | chunk4 | gap for the resistance: a reverse-biased diode carries almost no steady current, so it needs a small-signal admittance. Chunk4 holds for the capacitance only | p.20209 | major |
| karimelahi | targets, formula passes | three resistances within 25 % | the rise from 350 to 800 nm is 83 ohm measured, 114 by the formula (+37 %) and 101 by the authors' own calculation (110, 160, 211 ohm; 11.7 fF), which the record omits. A constant contact resistance cannot explain it. Add the rise as a target | p.20209 | major |
| fretwurst | readiness | chunk4, conditional | gap: section 6 names ohmic contacts only | p.1-2 | major |
| stavitski PtSi 001 | doping | 1.9e26 or about 1.5e26 m^-3 | 1.5e26. In Fig. 3a the 1.5e-8 ohm cm^2 point sits at 1.5e20 cm^-3, a doping listed in Fig. 1; the text's two orders of magnitude down to 4.7e19 fit only 2.3e-9 at 1.9e20. | p.379; Fig. 3a, p.380 | major |
| goppl finger-capacitor | sanity_check, formula | 55 and 145 fF | 33 and 86 fF for 16 fingers (estimate; a 2D solution in uniform silicon gives 82). The factor 2.6 and the conclusion stay | - | minor |
| goppl cpw | tolerance | 3 % | 2 %: a crude series correction for the oxide gives 4.87, 1.9 % high in frequency, and would pass 3 % (estimate) | - | minor |
| kukkadapu lvdt | missing, primary turns | 713, assumed | 24.5 ohm and 32 AWG give about 700 (estimate, handbook wire resistance), which supports the bare-wire pitch | p.5 | minor |
| karimelahi | capacitance; 25 C | one ring; p.20209 | the printed RC bandwidths imply 12.1, 13.2 and 12.1 fF; 25 C is on p.20210, for the optical test | p.20209-20210 | minor |
| mallik | gold at 40 us; mould radius; wire length | 43 A; N/A; 6 mm | 44 A; about 1 mm if Fig. 4 is to scale; the text also names 4 mm wires, but Table 1 supports 6 | p.489, 492 | minor |
| tarter | board | k missing | also printed: 0.032 in thick, two 2 oz copper layers, 4 x 4 vias, 0.16 in planes. Convection and package substrate stay absent | p.876 | minor |
| shoemaker | GaN thickness | 1314 nm | the paper also says 1369 nm | p.5037, 5041 | minor |

## Inputs that depend on the target

- **Goppl line:** 5.05 is fitted to the target, 5.22 is simulated; both are correctly kept out.
- **Goppl fingers:** the internal quality factor 2.3e5 comes from other devices of the series; at most 4 % effect. Compute C' instead of taking the authors' 1.27e-10 F/m.
- **Fretwurst:** 3.81e12 cm^-3 and the oxide charge come from the target curves; correctly excluded.

## Goppl: is the missing distance fatal?

It does not enter the line record. Finger record (3D estimate, Q against the measured value):

| Pairs | 0.66 rule | distance +/-30 % | 6.6 um everywhere |
|---|---|---|---|
| 8 | +11 % | +13 to +10 % | +25 % |
| 6 | +2 % | +4 to 0 % | +17 % |
| 4 | +14 % | +19 to +12 % | +34 % |
| 2 | +16 % | +24 to +11 % | +35 % |

Fair at 25 % if the rule is fixed before the run; not fair if the line gap is used by default. The oxide tolerance adds +/-6 points, an end gap of 2 to 5 um up to 6.

Formulas: partial capacitance gives 5.88 and 2.173 GHz at 28.449 mm, 7.3 % low: fails. A 2D solution with zero-thickness metal gives 5.05, with film thickness about 4.96, so +0.9 % in frequency before kinetic inductance. The finger formula gives 33 or 86 fF depending on the permittivity: fails.

## Kukkadapu: magnet as a current sheet

Confirmed by a run. A 0.05 mm wide `coil-current` domain with one turn carrying coercivity times length (38.8 kA), around a domain of relative permeability 1.05 (assumed), is accepted. With `inductance: true` the force follows from two runs 0.5 mm apart. 37,000 unknowns, 553 MB peak.

- Relative force 0.921, 0.874, 0.789 against 0.92, 0.88, 0.79 measured. Absolute 0.935 N/A for 468 turns: the 41 % excess is confirmed and unexplained.
- Departure from the line 0.468 % at 4 mm and 0.753 % at 5 mm, unchanged by the mesh; measured 0.43 and 0.66 to 0.69.

## Missing in DevLog-068 section 6

- **Karimelahi:** small-signal admittance or a series-resistance output; oxide domains in the same solution (fringing field); depth or doped length (47.1 um) as a scale factor; contact resistance; temperature setting.
- **Fretwurst:** gate contact on an insulator with work function; insulator domains named in the interface; fixed interface charge; integrated electron density as an output (or threshold extraction from current); axisymmetric form or a 1D cut; temperature setting; mesh grading from below 1 nm to 200 um.

## Grades and readiness

All grades stay. Readiness: karimelahi chunk4 to gap (resistance); fretwurst chunk4 to gap until the gate contact is in the interface. C records: the named input is absent from text, captions and tables in all six (keyword search and selected pages).

## Ranking of the four runnable records

1. **goppl finger capacitor**: 3D, no formula predicts it, spans a factor 26.
2. **goppl line**: the thin oxide defeats the usual formula; six lengths test one number.
3. **kukkadapu lvdt**: needs 0.1 % field accuracy, but a filament sum passes.
4. **kukkadapu voice coil**: smooth curve; a filament sum passes within 0.01.

Later: Mallik would rank first or second (strong coupling); Karimelahi and Fretwurst are mostly input tests.

| Blind copy | Must hold | Must hide |
|---|---|---|
| fingers | finger length, width, separation; pairs 8, 6, 4, 2; end gap 3.3 um (assumed); ground distance by the 0.66 rule; line section; oxide 550 nm; 11.6 and 3.78; length 28.449 mm; 50 ohm load; internal Q 2.3e5; circuit equations 14 to 21 | all loaded Q; simulated capacitances; measured frequencies; 40 % length correction; 5.05, 5.22, C', L', 59.7 ohm; Figs. 4, 6, 7; the table above |
| line | w, s, film, oxide and substrate thickness; 11.6 and 3.78; six lengths; f = c / (2 l sqrt(eps)) | measured frequencies; 5.05, 5.22, C', L', 59.7 ohm; Fig. 3; the estimates above |

## Not checked

No Goppl case ran on the engine; whether the 3D finger mesh fits in 2 GB is open. Read as text, not as page image: Kukkadapu p.12, 16 and 17, Karimelahi p.20204, 20207 and 20215, Fretwurst p.1, 3 (text) and 5, Mallik Table 1, Stavitski p.379, most pages of the C papers. Targets of the C records, companion papers, supplements and licences. The thermal estimates of Mallik were not repeated.
