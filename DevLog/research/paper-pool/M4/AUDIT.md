# Audit of the M4 records

Date: 2026-12-26. Second reading of the ten A and B records and the polyimide table against the page images; C and rejected ones briefly. No record changed. "Engine" = this repo's solver, run by the auditor in scratch. "Filament" = a small 2D solver written for this audit (London or resistive metal), an estimate; it gives the exact DC resistance, the wide-plate limit within about 1 %, and the authors' plotted curves in Tolpygo 2021 as read by eye.

| Record | Grade | Proposed | Reason |
|---|---|---|---|
| curtis1938 | A | A | confirmed; low discrimination |
| moldover1988-argon | A | A | confirmed |
| moldover1988-shell | B | B | two target conditions must change |
| simons1993 | B | B | runs now; one point and the tolerance are wrong |
| tolpygo2021-ground-slot | B | B | best London test of the set |
| tolpygo2021-nb-line | B | B, reduced | keep the 0.35 um stripline and the first three microstrips; the rest report only |
| zhang2024 | B | B, weak | 8 % tolerance hides the ground-film effect it should test |
| tolpygo2014 | B | C | a correct solver misses three of four targets. B again if Fig. 5 replaces Table II |
| taub1993 | B | C | unstated backside moves the permittivity 12 %; wafer identity is contradictory |
| wang2019 | B | C | film loss comes from a line model with a loss-free ground |
| hd4110 table | data | loss rows not usable | same cause |
| marshall2010 | C | C | undercut is not given; the modulus formula assumes none (p. 314) |
| cassard2013 | rejected | rejected | brief look at the text; no independent target found |

## Errors: 0 blocker, 10 major, 6 minor

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| tolpygo2014 | targets | Table II, 4 % and 8 % | filament at 90 nm: 0.563, 0.405, 0.272, 0.169, that is -16, -8, -7, 0 %. Fig. 5 for the same line reads about 0.59, 0.43, 0.28, 0.18 (-3 to -5 %). The "2 % and 5 to 7 %" of the authors refers to Fig. 5, not to Table II | p. 4 | major |
| tolpygo2021-line | target, 1 um asymmetric lines | 0.305, 0.258, 4 % | values right, but the wafers are from another process (SC1) than the sectioned one (SC2). Filament with the stored thicknesses: 0.283, 0.240 (-7 %) | Tables II, III; p. 8, 14 | major |
| tolpygo2021-line | target, 2215 nm microstrip | 0.975, 6 % | the authors' own solver misses it by 7 %; filament +8 %. The measured height, 2.33 um, is omitted | p. 6-7 | major |
| tolpygo2021-line | tolerance, symmetric stripline | 6 % | one wafer. Fig. 6 shows runs up to about 25 % higher at 0.35 um; 84 % of results lie within 10 %. Filament +3.5 % and +7 %. Use 10 %, or the mean of Fig. 6 | p. 6-7 | major |
| wang2019, hd4110 | loss tangent as input | 0.023-0.0245 | the authors' line resistance starts at about 450 ohm/m, the DC value of the strip alone, so the ground has no loss. Filament with a 1 um ground is 30 to 49 % higher. Re-extracted: about 0.010, 0.014, 0.016, 0.017; permittivity 0.4 to 1.2 % lower | Figs. 4, 5, p. 3 | major |
| taub1993 | loss of the 2500-3300 ohm cm wafer; difference | 0.55; 0.48 dB/cm | Fig. 2 reads 0.505. That curve coincides with curve d of Fig. 1, not b (0.60). The difference is 0.48 or 0.58; both fall in the computed range 0.31 to 0.68, so it tests little | p. 59 | major |
| taub1993 | missing, backside | "not computed" | engine: 5.78 open, 6.62 on a metal chuck | p. 57 | major |
| simons1993 | target at 38.5 GHz | 6.2 | plot reads 6.04; order n = 20 gives about 6.1. Engine 5.59 | Fig. 2, p. 7 | major |
| moldover1988-shell | target condition | more than one coupled mode in the band | the drawn outline has one axisymmetric mode near 13.2 kHz (13.03 to 13.06); neighbours are at 11.9 and 15.5. The multiplet needs 3D or the joint | p. 104 | major |
| moldover1988-shell | tolerance, outside pressure | 7 % | engine with the drawn outline: -3.54e-11, 8 % low. Use 10 %. Inside pressure: 2.92e-11, 3.6 % low, just passes 4 % | p. 120 | major |

Minor: simons1993, the ring radius is drawn to the inner edge of the slot (lowers the measured permittivity 1.0 %), the feed is described (101.6 um microstrip on the back, 927.1 um past the slot; Fig. 1), and the authors' curve reads 4.39, 4.9, 5.36, 5.68 at 10 to 40 GHz. curtis1938, diameter 347.68385 mm (p. 404). taub1993, 4/2 is in the text of p. 57, not in Fig. 1. zhang2024, width and gap are design values.

All other graded values, units and conversions agree, including the Moldover frequencies and the 1938 henry conversion.

## Independence

- **Penetration depth 90 nm**: assumed in 2014, not fitted. The 2021 paper names the 2014 inductance data as one of its origins, so agreement on the 2014 record is not proof of the value. The slot ratio is the fairest test: 85 to 96 nm moves it by 1 to 4 %; filament at 90 nm gives 1.18, 1.35, 1.58 against 1.155, 1.33, 1.565.
- **Wang**: the phase mostly repeats the film permittivity; the loss is not a fair test. With the re-extracted film the filament gives 0.16, 0.23, 0.35, 0.45 dB/mm against 0.147, 0.198, 0.331, 0.443.
- **Zhang**: 19.3 pH/sq is from DC data and is fair; 20.9 must stay hidden. Filament with the ground film: 2.5 to 2.9 % below the data; formula without it: about 2 % above.
- **Moldover argon**: the pressure terms come from the same frequencies (about 0.012 %); frequency ratios are free of them. Volume is independent.
- **Shell**: handbook modulus, independent. **Curtis**: fair with 1.00050; 1.000479 is circular.

## Runs on the present engine

| Case | Formula | Engine | Measured | Mesh, peak memory |
|---|---|---|---|---|
| Argon sphere, modes 2-6 | +178 to +91 ppm (record) | +183, +140, +120, +112, +110 ppm | 0 | 14k nodes, under 0.3 GB |
| Solenoid | sheet 103.480 mH | 103.314 mH (-0.04 %) | 103.358 | 25k nodes, 0.2 GB |
| Shell mode | 13.61 kHz | 13.03 to 13.06 | 13.22 | 23k nodes, 0.5 GB |
| Slotline, 4.6 / 9 / 19.6 / 30.8 / 38.5 GHz | 6.35 (static) | 3.83, 4.23, 4.85, 5.32, 5.59 | 4.1, 4.6, 4.95, 5.45, 6.04 | 11k-14k nodes, 0.3 GB |
| CPW 6/3, 10 GHz | 5.90 | 5.78 static, 5.80 mode solver | 5.92 | 13k-22k nodes, 0.25 GB |

- **Shell volume change**: integrated by the auditor from the wall displacement.
- **Sphere**: needs 0.05 % (500 ppm); mesh error is below about 20 ppm. Adding the measured half width to the measured frequency leaves 2 to 7 ppm, so a wall-loss condition would give a far sharper test.
- **Sheet metal at GHz works**, as thin metal cut out or as a perfect-conductor line. Zero thickness raises the slotline by 1.1 % and the CPW by 2.4 %: use 2.5 um.
- **Slotline**: over all 18 points the engine is 4 to 5 % below the data and 1 to 2 % below the authors' curve. The stored 4 % on the mean would fail. Use 10 % per point, 6 % on the mean, 3 % against the curve.

## What the chunk 4 solver must offer, against lane J2

| Need | Records | J2 text |
|---|---|---|
| Planar (x, y) form. The present module is axisymmetric only | all | "axisymmetric or planar": must be planar; EM-61 alone could be met without it |
| Net current per conductor, and per group of separate parts (two grounds, cut grounds) | all | not stated; EM-05 uses an applied field and does not test it |
| Return current: group sum of -1 A, open outer boundary | all | not stated |
| Penetration depth per conductor; stationary study | Tolpygo, Zhang | London term yes, rest open |
| Complex, with conductivity in strip and ground, 10 to 60 GHz | Wang, Taub loss | yes |
| Outputs: L' total, magnetic and kinetic; R' per conductor | all | R', L', loss yes; split open |
| R, L, G, C to complex propagation constant | Wang, Taub loss | absent |
| Sheet with kinetic inductance | Zhang | absent; helpful, not required |

Required accuracy: 0.5 % on L' (targets 4 to 10 %), 2 % on R'. Suggested gate: a two-conductor line with +1 and -1 A.

## Ranking of runnable records, by how much they test the solver

1. simons1993 (static formula misses by 55 %). 2. moldover1988-shell (the outline moves the mode from +3.0 to about -1.3 %). 3. moldover1988-argon (formula passes; curved boundary, mode matching). 4. curtis1938 (formula passes; end effect, open boundary). 5. taub1993, as C.

Blind copies:
- **simons1993**. Hold: slot 101.6 um, silicon 381 um with 11.7, gold 2.5 um as perfect conductor, no back metal, air both sides, five frequencies, definition of effective permittivity. Hide: all plotted points, authors' curve, resonance orders with ring length (they give the answer), attenuation, this audit's results.
- **moldover1988-shell**. Hold: inner radius 88.93, outer 108.0, belt 107.96 by 46.0, boss 50.8 by 160.0 mm, rim remark, 197 GPa, 0.297, 7960 kg/m3, bonded joint, both pressure cases, "axisymmetric mode with the largest volume change between 12.5 and 14 kHz". Hide: 13.22, 13.245, 13.080 and 13.190 kHz, the 13.1-13.3 band, 13.58 kHz, measured and calculated compliances.

## Not checked

Tolpygo 2021 Figs. 9-12 and the unused rows of its tables; journal versions of the arXiv papers; Curtis winding and bridge sections; Moldover Table 6 as an image; Marshall and Cassard page images; origin of the steel modulus. One trial (slotline in a 60 mm box) reached 3.1 GB, above the 2 GB limit; smaller boxes gave the same value.
