WARNING: this file contains answers. Do not read it before the run of the paper is finished and frozen.

# Fourth round: leak check

Written 2026-12-26 15:59 PST by a reader who prepared none of the files. No simulation was run. Read: blind files, keys, records in N1, and the papers, with the set-up figures and result figures looked at as images. Limits and graded values are unchanged. Old wording is in each key under `withheld_from_blind_copy`, marked `changed_by: leak check`. The records in N1 still have the old wording.

## Hints found and reworded

| File | Hint | Now |
|---|---|---|
| romerogarcia2011, stop bands | windows 0.40 to 0.60 and 0.66 to 0.79 have their middles (0.50, 0.725) next to the answers (0.485, 0.72); two thirds of the second window passes its limit | lower and upper half of the whole range, split at 0.57 |
| romerogarcia2011, pocket peaks | four names plus the range 0.35 to 0.66: four evenly spaced peaks (0.412, 0.474, 0.536, 0.598) pass all three graded peaks (0.398, 0.539, 0.598) | upper end taken from the runner's own straight-channel run; "number of measured peaks is not stated". The graded names 1, 3, 4 still tell that there are at least four |
| sanchezdehesa2010 | "first stop band" in the name of the absorbed power | "around the largest reflected power", searched from 0.3 to 2.5 kHz |

## Judged not to be leaks
- sanchezdehesa2010: the band 1.25 to 1.85 kHz defines the mean, so it must stay. It tells no more than c/(2a) = 1.56 kHz does. The powers are not hinted at.
- romerogarcia2011: 0.484, the frequency of the pressure profile, equals the first stop band centre within the reading. The profile was measured there, so it must stay. Bragg's 0.5 tells as much.
- arreolalucas2016: the six calibration values must be visible. No later mode follows from them by a simple rule above mode 11 (see below).
- spinner1958: the calibration value gives the second resonance of the square bar (twice the first, 0.05 % off). That one point is no test.
- liu2020: the text on the end plate is geometry seen in Fig. 4b.
- Limits: none gives a size or sign away. Different limits for the two barriers show the error of the method only.

## Omissions corrected
- romerogarcia2011: the rule for extra peaks had no width. In Fig. 6a the measured curve with pocket also has a broad hump near 0.495, about 5 dB above the straight channel; by the old rule it would be a numbered peak and shift peaks 3 and 4. Now at most 0.015 wide at half of the excess (our choice, from the look of the measured peaks). Peak 2 of the pressure profile is 1 by definition and is no longer counted as a passed point.
- thibodeau1938: P and Q were not defined, nor the sign; width 28.3 cm is at mid-height, thickness is a mean.
- spinner1958: the Poisson ratio 0.285 had no source.
- arreolalucas2016: no rule for a best nu at an end of the range (see judgement calls).

## Geometry against the figures: no difference
- wood1989 Fig. 1 and 5: steel above, 4.40 x 2.20 + 2.20 x 0.16 in, line at a/2 from the side edge.
- romerogarcia2011 Fig. 5a and 6a: x = 0 at the first cylinders, three rows on each side, pocket at the fourth of seven, one side.
- sanchezdehesa2010 Fig. 4: three rows of nine, loudspeaker normal to the rows. The rear distance is drawn to the middle cylinder of the last row. The main run counts from the surface, the axis is reported as well.
- spinner1958 p.461 with Fig. 2: twelve plain bars, one length and width.
- thibodeau1938 Fig. 2 and pp.400-402: disk in the middle, y along the load, x across it.
- arreolalucas2016 Fig. 3 and section 4: plain plate, coils at the ends of a long side, no contact.
- liu2020 Fig. 4b: plate at the free end about 91 x 88 um when scaled on 1100 um; the same scale gives 71 um for the 70 um beam.

## Simple estimates, calculated for this check

| Paper | Estimate | Passes |
|---|---|---|
| wood1989 | strip theory, e_x in 1e-4: steel -4.30 and -2.47 against -3.9 and -1.5; brass 5.06 and 3.16 against 5.95 and 1.9 | 1 of 4 (steel at the joint) |
| thibodeau1938 | rigid disk in an infinite sheet, nu 0.5: largest difference 0.066 across and 0.093 along the load | all 19 points |
| spinner1958 | static torsion constant, G from the square bar: first mode +0.03 to -0.87 %, second +0.07 to -3.33 % | first mode 3 of 11, second 3 of 12 (one is the square bar) |
| liu2020 | uniform clamped beam, no data needed: 6.267 and 17.55 against 6.299 and 17.68 | both |
| arreolalucas2016 | Timoshenko beam and corrected length modes, with the authors' E and nu: modes 7 to 10 within 1.1 %; mode 12 5 % off, later ones not in order because width modes are missing | 4 of 9 |
| sanchezdehesa2010 | three rows as lumped mass and compliance: sample 1 0.76 / 0.24 against 0.49 / 0.39; sample 2 0.09 / 0.91 against 0.10 / 0.88 | 3 of 4 (reflected power of sample 1 fails) |
| romerogarcia2011 | Bragg 0.5 and 0.707 (diagonal) against 0.485 and 0.72 | both stop bands; nothing for pocket or profile |

## Can each target fail?
- Yes: wood1989, spinner1958 (except the square bar), sanchezdehesa2010 (no barrier at all fails every graded point), romerogarcia2011 pocket peaks and profile, arreolalucas2016 from mode 12 up.
- Hardly: thibodeau1938 (any right-looking disk solution passes) and liu2020 (any slender clamped beam passes; the layers and the plate move the ratios by less than the limit).
- arreolalucas2016 is still a real test after the calibration: two constants cannot fix nine further modes. But the limit of 2 % spans neighbours at modes 15, 18, 25 and 30, so a count wrong by one can pass there.

## Judgement calls, not decided here
1. arreolalucas2016: from the authors' own differences and the nu sensitivities in the record, the least-squares nu comes out near 0.41, beyond the end 0.40 of the search range. The calibration will probably stop at 0.40. That lowers shear-type modes by about 1 % against the authors' fit and may cost mode 12, already 1.33 % low in their fit.
2. romerogarcia2011: numbering depends on the weak peak 2 (about 4 dB). If the model does not show it above 2 dB, peaks 3 and 4 fail by numbering, not by physics. The width rule is our choice.
3. thibodeau1938 and liu2020: call them checks of the input. For liu2020 the plate was also chosen partly because the ratios support it.
4. spinner1958: the limit 0.35 % above ratio 3 rests on the depth error of the flattest bar (0.32 %). At ratio 3.3 to 5 that error is 0.11 to 0.16 %, so about 0.25 % would follow from the same reason. Not changed.
5. romerogarcia2011: the 4.5 % in the limits is the authors' own miss for the first pocket peak, a measure of the model, not of the experiment.
6. sanchezdehesa2010: the authors' calculated reflected power for sample 1 lies above the measured dots over much of the band, so a correct model may come close to the limit. Their line was not digitised.

## make_blind.py
Its 31 tests pass and `--check` passes for the seven pairs before and after the edits. Three groups of invented records (target 6.797 GHz and others):

| Hidden in | Caught | Missed |
|---|---|---|
| note | 6.797 GHz, f=6.797, 6.797GHz, -0.39e-3 | 6.8 (two digits), 18,171 and 18 171, 3.9 x 10^-4, 390 microstrain, "four peaks", an answer of exactly 1, "p. 6.797" and "x/6.797" (taken for places), numbers in the citation, in a field name, or in the first cell of a row |
| range | range that starts or ends at the answer | range centred on the answer (6.7 to 6.9; 6.8 +/- 0.1) |
| other unit | MHz, kHz, F, mm from in, 39.4 % as 0.394 | period, wavelength, angular frequency, rpm, m to in, dB to ratio, unit written with a degree sign, any conversion of a two-digit answer (3.9 ksi as 26.9 MPa, 39 % as 0.39) |

The tool was not changed. Worth adding: thousands separators, "x 10^", ranges whose middle is an answer. A person still has to read every copy.
