# Audit of the X2 record

Date: 2026-12-26. Second reading of the one public record, campbell1988-inp-ingaas-avalanche-gain, against the page images (p.496-499; p.500 not needed). The two private records of X2 were not opened. No engine run; no record changed. Severity as in X1/AUDIT.md.

| Record | Grade now | Proposed | Engine | Verdict |
|---|---|---|---|---|
| campbell1988-inp-ingaas-avalanche-gain | C | C | gap, confirmed | correct with small changes |

No blocker, no major, 3 minor.

## Errors

| Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|
| missing, multiplication doping: effect on breakdown | about -/+5 V for +/-5 % | that holds for a 0.7 um layer (57.7, 53.3, 48.3 V). For the 0.6 um the record assumes it is about -/+2 V (64.9, 63.3, 61.4 V). Auditor estimate with the printed ionisation laws and the record's permittivities | p.498 laws | minor |
| missing, multiplication doping: gain at 52 V, 0.7 um | 7, 17, breakdown | 9, 42, breakdown with a 1.0 V built-in potential. This close to breakdown the middle value depends on that choice; give it as "above 15" | as above | minor |
| targets | quantum efficiency not listed | measured with a 3 um absorber and an anti-reflection coating: above 90 % from 1.2 to 1.45 um, 75 % at 1.5 um. The only measurement whose device has a stated absorber thickness. An absorption formula covers it, so report only | p.498; Fig. 4, p.499 | minor |

## Confirmed

- Every layer thickness and doping, including the conflicts between text and Fig. 1 (buffer 1e18 against 1e19, grading layers 2e16 against 1.5e16 cm^-3).
- All six ionisation laws, digit by digit.
- Fig. 3: gain points and the breakdown at about 63.6 V, within the stated reading error.
- Fields at 50 V: 6.2e5 and 1.0e5 V/cm printed.
- The multiplication doping was adjusted to the gain curve and neither the value nor the range is printed (p.498). Gain and breakdown are therefore not predictions. Grade C stands.
- The breakdown estimate repeats: 63.3 V here against 64.5 V in the record and 63.6 V measured. The effects of the other layers repeat too: -10 V for a 0.7 um layer, -12 V for 5e15 cm^-3 in the absorber, -10 V for a 1.8 um absorber.
- The 2.2 ps and 72 GHz follow from 0.5 x 0.6 um / (v_n + v_p). A one-line formula passes, so 70 GHz must stay ungraded.
- Code: packages/physics and packages/spec hold no carrier transport, band offset or impact ionisation on 2026-12-26.

## Not checked

References 18 and 19 (source of the ionisation laws), the permittivities (the record labels them unsourced), the estimate of about 13 ps from Eq. 10, and the DOI.
