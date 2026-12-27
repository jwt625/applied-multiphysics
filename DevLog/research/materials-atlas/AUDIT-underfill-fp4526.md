# Audit: underfill FP4526 observation table

2026-12-26, independent check. Script: `audit_underfill_fp4526.py` (same folder; reads the vector drawings of the thesis). Table not edited.

**Result: 75 of 75 rows compared with page images. No wrong number, sign, exponent or unit. One process error repeated over 39 rows, one missing warning, a few small metadata gaps. No value came from another product.** The relaxation times are transcribed correctly, but the source contradicts itself.

## Curves (all read again)
| Curve | Points checked | Result |
|---|---|---|
| Fig. 7.4 G' master | 99 of 99 | all match a drawn symbol; the axis is rad/s (130 C data at 0.1 Hz sit at 0.62) |
| Fig. 7.5 shift | 20 of 20 | match to 0.01 |
| Fig. 7.3 at 1 and 0.1 Hz | 14 of 14 at 0.1 Hz; at 1 Hz, 10 of 11 (140 C by eye only) | within 4 % |
| Fig. 7.2 Tg | 7 of 7 | match to 0.1 K |
| Fig. 7.6 shrinkage (bitmap) | 6, by eye | within 0.0002 |
| 2003 Figs. 2, 3 (bitmap) | 11 end values, by eye | within 5 MPa (G), 1 MPa (K) |

The stated reading errors are fair.

## Conflicts
**(a) Relaxation times. Mismatch: shown. Cause: unresolved.**
- The authors' own fitted line in Fig. 7.4 is reproduced by Table 7.4 with every time multiplied by 98 (log10 factor 1.99, rms 0.004 in log10 G). As printed: rms 0.22; at 1 rad/s it gives 206 MPa against 437 MPa drawn.
- Excluded: Hz instead of rad/s (a factor 15 remains), natural log (rms 0.14), reversed shift direction (rms 0.69), unshifted data (the 130 C curve of Fig. 7.3 confirms the master curve).
- Tempting cause: the measured shift reaches -2 at 145.3 C, and the printed final Tg is 144.8 C, so the times would be right at a reference of Tg. The control speaks against this as a full explanation: the thesis's own resin F65 (Tables 3.4, 3.5, Fig. 3.10, reference 120 C, Tg 118 C) is off in the same direction by a factor of about 300, where a Tg reference explains only about 3. An error common to the thesis's tables is more likely.
- The two printed shift branches equal 1 at 133.3 C (WLF) and 154.6 C (Arrhenius), not at 130 C, where they give log10 aT of 0.84 and 0.77. They cross at 403.4 K.

**(b) G 1.08 GPa against E 8.5 GPa. Incompatible as elastic constants of one state: shown. Shear value too low: likely.**
- G = 1081.6 MPa gives E of 2.8 GPa (nu 0.30) and at most 3.25 GPa. E = 8.5 GPa needs G of 2.8 to 3.3 GPa.
- Temperature does not explain it: G' at 40 C is already 1030 to 1069 MPa. Filler does not either: both sources say 63 wt%.
- For 47 vol% silica (thesis densities 2.20 and 1.16), a rigid-sphere lower bound allows a matrix G of at most about 360 MPa; the thesis's unfilled resin has 833 MPa, and its 65 wt% resin 2212 MPa.
- The thesis (p.44) says its first shear fixture deviated strongly for stiff samples and that a stiffness correction was used. Which fixture served FP4526 is not stated. The sheet gives no test standard or temperature.
- The 2003 coefficients sum to G 1047 and K 1249 MPa, hence E 2.5 GPa: same group, not independent.

**(c) Tg 133 against 144.8 C: likely method and cure. Two shift sets: different functions, shown.**
- 133 C is TMA (sheet, 165 C cure). 144.8 C is DSC at full conversion; the thesis method (pp.42-43) heats to 300 C first and rescans at 10 C/min. By the printed DiBenedetto fit, 133 C needs only conversion 0.968. The shares of method and cure cannot be separated. The 2003 value has no method and may be the vendor's.
- The 2003 set is one WLF over -40 to 150 C. It is not a re-referenced 2007 set (C1C2 is 21215 against 471). It misses the measured 2007 shifts by +2.4 decades at 40 C and +2.2 at 175 C.

## Product identity and shrinkage
- Same name and filler (63 %) in all three. The 2003 paper does not say weight, but the group's thesis does. Supplier line Hysol to Loctite; formulation continuity to 2014 is **likely, not shown**. Cure differs: 130 C, 60 min (Delft package) against 165 C, 15 to 30 min (sheet).
- Shrinkage 0.8 %: **linear likely, not stated**. In the package model (Fig. 7.9b) the shrinkage strain (-0.0085) nearly equals the normal strain component (-0.0095), so it acts per direction; as a volume strain each direction would get -0.0028. Against certainty: a thin disc bonded to plates can turn volume strain into thickness strain. The curve starts at about 5 min, near gelation, so earlier shrinkage is absent.

## Use in simulation
| Fit as default | Condition |
|---|---|
| alpha 33e-6 /K | 40 to 90 C, sheet cure |
| alpha 101e-6 /K | 190 to 220 C |
| Tg 133 C | TMA, sheet cure; show 144.8 C (DSC) beside it |
| E 8.5 GPa | datasheet; elastic, below Tg; temperature and standard unknown; no Poisson ratio in the sources |
| filler 63 wt%, viscosity 4.7 Pa s at 25 C, gel time 9 min at 121 C | datasheet |

**Not yet:** the Prony set as printed; the printed shift constants with a 130 C reference; the 2003 shift set; G_glassy and all G' as absolute stiffness; the 2003 G and K terms (no relaxation times, bulk not measured in 2007); shrinkage (unless labelled linear by assumption); cure kinetics (no initial conversion; energy unit inferred); specific gravity as cured density. For the shape of relaxation only: times x 98 with the measured shift points, labelled `derived`.

## Exact corrections
| Severity | Rows | Correction |
|---|---|---|
| medium | 39: the 35 of set `yang2007-shear-prony`, `log10_aT--001`, `G_storage--001..003` | `process` "cured 60 min at 130 C" is the package cure (p.129), not stated for the DMA sample. Use "fully cured; schedule not stated for this resin (thesis method p.46: 165 C, 5 h)" |
| medium | `G_glassy--001`, `G_storage--001..003` | add to `note`: absolute level doubtful, about 3 times below the datasheet modulus; fixture stiffness limit p.44 |
| low | `prony_tau--001` | note: factor is 98 against the authors' own fit line; same fault in the thesis's Table 3.5; cause unknown |
| low | `cure_shrinkage--001, --002` | note: used per direction in the package model (p.133), so linear is likely; starts near gelation |
| low | `cure_Ea--001` | note: kJ also supported by the sheet: 9 min gel at 121 C becomes 5.7 min at 130 C, near the 5 min start of shrinkage |
| low | `Tg--003, --004, --005` | method: "heating rate not stated for this resin; thesis method 10 C/min (p.42)" |
| low | `wlf_Tref--002` | `basis` "evaluated": it is a chosen reference; say so in `note` |
| low | `filler_mass_fraction--002` | `basis` "evaluated" is not supported; origin not stated |

## Republishing
- Thesis: "All rights reserved"; no reproduction without the author's written permission.
- 2003 paper: copyright IEEE 2003; no reuse licence printed.
- Datasheet: reference only, not for specifications; no statement on reuse of data. Website terms not obtained (request refused).
- None grants a data licence. The table holds numbers and citations only. The 99-point digitized curve is the largest single extract; whether to publish it is the owner's decision.

## Not checked
Primary papers behind the shrinkage and bulk data (Hof 1999, Yang 2001, Ernst 2002: repository page refused, not retried); an older Hysol sheet; Henkel web terms; cause of the factor 98.
